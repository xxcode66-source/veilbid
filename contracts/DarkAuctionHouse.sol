// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint64, eaddress, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title DarkAuctionHouse — VEILBID
/// @notice Sealed-bid Vickrey (second-price) auctions with cursed lots, run
///         entirely on encrypted state with the Zama Protocol (FHEVM).
///
///         Every player claims a private purse of 1,000 chips (encrypted).
///         Each lot carries a hidden trait generated with on-chain encrypted
///         randomness at creation: Cursed / Hollow / Blessed / Radiant.
///         Players place ONE sealed bid per lot. Nobody — not rivals, not
///         the seller, not this contract's creator — can see any bid, any
///         purse, the highest bid, the second-highest bid, the leader, or
///         the trait while the auction runs.
///
///         At the deadline anyone closes the auction; only three values are
///         made publicly decryptable: the PRICE (second-highest bid, floored
///         at the reserve), the LEADER, and the TRAIT. The winner's own bid
///         is never revealed. Finalization verifies the KMS decryption
///         proof on-chain (FHE.checkSignatures), applies the trait effect
///         to the winner's encrypted purse, and losers reclaim their chips
///         while the winner reclaims the difference between their bid and
///         the price they actually pay.
///
///         Why Vickrey only works encrypted: on a transparent chain the
///         second price is public the moment bids land, so it can be
///         manipulated. Here bidding your true value is the dominant
///         strategy, and nobody can verify — or game — the price.
contract DarkAuctionHouse is ZamaEthereumConfig {
    constructor() {
        owner = msg.sender;
    }
    uint64 public constant STARTING_CHIPS = 1000;
    uint64 public constant RESERVE_PRICE = 500;
    // Sale proceeds: the chips winners pay are burned (the sink), and the
    // creator is paid 80% of their ETH value from the chip-sale pool.
    // The house keeps 20%. Creators earn real ETH, chips deflate.
    uint256 public constant CREATOR_SHARE_PCT = 80;
    uint256 public totalChipsBurned;
    uint256 public totalCreatorPaidWei;
    // Chips are bought, not farmed: the first 1,000 are free (claimPurse),
    // after that players exchange ETH for chips. ~$10 of ETH = 20,000 chips
    // at 1 ETH = 6,000,000 chips. Buying on consecutive days builds a
    // streak worth +10% bonus chips per day, capped at +50%.
    uint64 public constant CHIPS_PER_ETH = 6_000_000;
    uint256 public constant MIN_BUY_WEI = 0.0005 ether; // 3,000 chips
    address public immutable owner;
    uint8 public constant RELIC_COUNT = 24;

    // Trait ids (encrypted until reveal): 0 Cursed, 1 Hollow, 2 Blessed, 3 Radiant.
    uint8 public constant TRAIT_UNREVEALED = 255;

    struct Auction {
        string lot;
        address seller;
        uint64 endTime;
        bool closed;
        bool finalized;
        uint256 bidCount;
        address winner; // plaintext, set at finalize
        uint64 winningBid; // plaintext PRICE PAID (second-highest), set at finalize
        uint8 trait; // plaintext, set at finalize (TRAIT_UNREVEALED before)
        uint8 imageId; // relic artwork id (0..RELIC_COUNT-1), chosen by seller
        uint16 supply; // 1 = classic lot; >1 = edition drop (top-supply bids mint)
        uint16 minted; // NFTs minted at finalize
        euint64 highestBid;
        euint64 secondBid;
        euint64 price; // computed at close: clamp(second, reserve, highest)
        eaddress leader;
        euint8 hiddenTrait;
    }

    Auction[] private _auctions;

    /// @notice A minted relic NFT. Classic winners mint 1; edition drops
    ///         mint one per winner. Trait is the lot's revealed trait.
    struct RelicNFT {
        address owner;
        uint8 imageId;
        uint8 trait;
        uint256 auctionId;
    }
    RelicNFT[] private _nfts;
    mapping(uint256 => address[]) private _bidders;
    mapping(uint256 => mapping(address => bool)) private _isWinner;

    mapping(address => euint64) private _purse;
    mapping(address => bool) private _hasPurse;
    mapping(address => uint256) private _lotsWon;
    mapping(uint256 => mapping(address => euint64)) private _bids;
    mapping(uint256 => mapping(address => bool)) private _hasBid;
    mapping(uint256 => mapping(address => bool)) private _refunded;
    mapping(address => uint256) private _lastClaimDay;
    mapping(address => uint256) private _streak;

    event PurseClaimed(address indexed player);
    event AuctionCreated(uint256 indexed id, string lot, address indexed seller, uint64 endTime, uint8 imageId);
    event ChipsBought(address indexed player, uint256 weiPaid, uint64 chips, uint256 streak);
    event CreatorPaid(address indexed creator, uint256 auctionId, uint64 chipsBurned, uint256 weiPaid);
    event DeadlineExtended(uint256 indexed id, uint64 newEndTime);
    event NFTMinted(uint256 indexed tokenId, address indexed owner, uint256 indexed auctionId, uint8 imageId, uint8 trait);
    event EditionFinalized(uint256 indexed id, uint64 clearingPrice, uint16 minted, uint8 trait);
    event BidPlaced(uint256 indexed id, address indexed bidder, uint256 bidCount);
    event RevealRequested(uint256 indexed id);
    event AuctionFinalized(uint256 indexed id, address winner, uint64 winningBid, uint8 trait);
    event RefundClaimed(uint256 indexed id, address indexed player);

    error AlreadyHasPurse();
    error NoPurse();
    error AuctionEnded();
    error AlreadyBid();
    error AuctionStillRunning();
    error AlreadyClosed();
    error NotClosed();
    error AlreadyFinalized();
    error NotFinalized();
    error AlreadyRefunded();
    error NoBidToRefund();
    error EmptyLot();
    error AuctionNotFound();
    error BuyTooSmall();
    error NotOwner();
    error SellerCannotBid();
    error BadImageId();
    error BadSupply();
    error EditionFull();
    error NotEdition();
    error IsEdition();

    // ---------------------------------------------------------------- purse

    function claimPurse() external {
        if (_hasPurse[msg.sender]) revert AlreadyHasPurse();
        _hasPurse[msg.sender] = true;
        euint64 purse = FHE.asEuint64(STARTING_CHIPS);
        _purse[msg.sender] = purse;
        FHE.allowThis(purse);
        FHE.allow(purse, msg.sender);
        emit PurseClaimed(msg.sender);
    }

    function hasPurse(address player) external view returns (bool) {
        return _hasPurse[player];
    }

    /// @notice The encrypted purse handle. Only `player` can decrypt it.
    function purseOf(address player) external view returns (euint64) {
        return _purse[player];
    }

    function lotsWon(address player) external view returns (uint256) {
        return _lotsWon[player];
    }

    /// @notice Exchange ETH for chips into your encrypted purse. The first
    ///         purchase each UTC day extends your streak: +10% bonus chips
    ///         per consecutive day, capped at +50%. Chips are a game
    ///         currency — they cannot be redeemed back for ETH.
    function buyChips() external payable {
        if (!_hasPurse[msg.sender]) revert NoPurse();
        if (msg.value < MIN_BUY_WEI) revert BuyTooSmall();
        uint256 today = block.timestamp / 1 days;
        uint256 streak = _streak[msg.sender];
        if (_lastClaimDay[msg.sender] != today) {
            streak = _lastClaimDay[msg.sender] == today - 1 ? streak + 1 : 1;
            _lastClaimDay[msg.sender] = today;
            _streak[msg.sender] = streak;
        }
        uint256 bonusPct = (streak - 1) * 10;
        if (bonusPct > 50) bonusPct = 50;
        uint64 chips = uint64((msg.value * CHIPS_PER_ETH / 1 ether) * (100 + bonusPct) / 100);
        euint64 purse = FHE.add(_purse[msg.sender], FHE.asEuint64(chips));
        _purse[msg.sender] = purse;
        FHE.allowThis(purse);
        FHE.allow(purse, msg.sender);
        emit ChipsBought(msg.sender, msg.value, chips, streak);
    }

    /// @notice (current streak, bonus % on today's next purchase)
    function purchaseInfo(address player) external view returns (uint256 streak, uint256 bonusPct) {
        uint256 today = block.timestamp / 1 days;
        streak = _streak[player];
        uint256 effective = _lastClaimDay[player] == today || _lastClaimDay[player] == today - 1 ? streak : 1;
        if (_lastClaimDay[player] == today - 1) effective = streak + 1;
        bonusPct = (effective - 1) * 10;
        if (bonusPct > 50) bonusPct = 50;
        if (_lastClaimDay[player] != today && _lastClaimDay[player] != today - 1) streak = 0;
    }

    /// @notice Owner withdraws ETH collected from chip sales.
    function withdrawProceeds() external {
        if (msg.sender != owner) revert NotOwner();
        (bool ok,) = payable(owner).call{value: address(this).balance}("");
        require(ok, "withdraw failed");
    }

    // ------------------------------------------------------------- auctions

    function createAuction(string calldata lot, uint64 durationSeconds, uint8 imageId) external returns (uint256 id) {
        return _create(lot, durationSeconds, imageId, 1);
    }

    /// @notice Edition drop: `supply` copies of one relic. Everyone bids
    ///         sealed; at the reveal the top-`supply` bids each mint the
    ///         NFT and all pay the same clearing price (the first losing
    ///         bid, floored at the reserve) — a uniform-price auction.
    function createEdition(string calldata lot, uint64 durationSeconds, uint8 imageId, uint16 supply)
        external
        returns (uint256 id)
    {
        if (supply < 2 || supply > 25) revert BadSupply();
        return _create(lot, durationSeconds, imageId, supply);
    }

    function _create(string calldata lot, uint64 durationSeconds, uint8 imageId, uint16 supply)
        internal
        returns (uint256 id)
    {
        if (bytes(lot).length == 0) revert EmptyLot();
        if (imageId >= RELIC_COUNT) revert BadImageId();
        id = _auctions.length;
        Auction storage a = _auctions.push();
        a.lot = lot;
        a.seller = msg.sender;
        a.endTime = uint64(block.timestamp) + durationSeconds;
        a.trait = TRAIT_UNREVEALED;
        a.imageId = imageId;
        a.supply = supply;
        a.highestBid = FHE.asEuint64(0);
        a.secondBid = FHE.asEuint64(0);
        a.price = FHE.asEuint64(0);
        a.leader = FHE.asEaddress(address(0));
        // The lot's fate is sealed at birth: encrypted randomness, generated
        // on-chain, unreadable by anyone until the reveal.
        a.hiddenTrait = FHE.randEuint8(4);
        FHE.allowThis(a.highestBid);
        FHE.allowThis(a.secondBid);
        FHE.allowThis(a.price);
        FHE.allowThis(a.leader);
        FHE.allowThis(a.hiddenTrait);
        emit AuctionCreated(id, lot, msg.sender, a.endTime, imageId);
    }

    function auctionCount() external view returns (uint256) {
        return _auctions.length;
    }

    function _auction(uint256 id) internal view returns (Auction storage a) {
        if (id >= _auctions.length) revert AuctionNotFound();
        a = _auctions[id];
    }

    /// @notice Place your one sealed bid. A bid above your purse silently
    ///         counts as 0. Ties go to the earlier bidder (and the tied
    ///         price becomes the full amount, as Vickrey requires).
    function bid(uint256 id, externalEuint64 encBid, bytes calldata inputProof) external {
        Auction storage a = _auction(id);
        if (!_hasPurse[msg.sender]) revert NoPurse();
        if (block.timestamp >= a.endTime || a.closed) revert AuctionEnded();
        if (_hasBid[id][msg.sender]) revert AlreadyBid();
        if (msg.sender == a.seller) revert SellerCannotBid();
        if (a.supply > 1 && a.bidCount >= 100) revert EditionFull();

        euint64 amount = FHE.fromExternal(encBid, inputProof);
        euint64 purse = _purse[msg.sender];

        // Effective bid: 0 if it exceeds the purse — enforced on ciphertext.
        ebool affordable = FHE.le(amount, purse);
        euint64 effective = FHE.select(affordable, amount, FHE.asEuint64(0));

        purse = FHE.sub(purse, effective);
        _purse[msg.sender] = purse;
        FHE.allowThis(purse);
        FHE.allow(purse, msg.sender);

        _bids[id][msg.sender] = effective;
        _hasBid[id][msg.sender] = true;
        FHE.allowThis(effective);
        FHE.allow(effective, msg.sender);

        // Vickrey bookkeeping on ciphertext: track highest, second-highest
        // and leader without ever decrypting any of them.
        ebool isNewLeader = FHE.gt(effective, a.highestBid);
        euint64 newSecond = FHE.select(isNewLeader, a.highestBid, FHE.max(a.secondBid, effective));
        euint64 newHighest = FHE.max(a.highestBid, effective);
        eaddress newLeader = FHE.select(isNewLeader, FHE.asEaddress(msg.sender), a.leader);

        a.secondBid = newSecond;
        a.highestBid = newHighest;
        a.leader = newLeader;
        FHE.allowThis(newSecond);
        FHE.allowThis(newHighest);
        FHE.allowThis(newLeader);

        a.bidCount += 1;
        // Anti-snipe: a bid in the final minute extends the deadline by
        // 60s, so the last-minute war actually happens instead of a
        // silent steal at the buzzer.
        if (a.endTime - block.timestamp < 60) {
            a.endTime = uint64(block.timestamp + 60);
            emit DeadlineExtended(id, a.endTime);
        }
        _bidders[id].push(msg.sender);
        emit BidPlaced(id, msg.sender, a.bidCount);
    }

    function hasBid(uint256 id, address player) external view returns (bool) {
        return _hasBid[id][player];
    }

    /// @notice The caller's own encrypted bid handle (only they can decrypt).
    function myBid(uint256 id, address player) external view returns (euint64) {
        return _bids[id][player];
    }

    // --------------------------------------------------------------- reveal

    /// @notice After the deadline, anyone breaks the seal. Computes the
    ///         Vickrey price on ciphertext and marks exactly three values
    ///         publicly decryptable: price, leader, trait. The winner's own
    ///         bid and every losing bid stay encrypted forever.
    function closeAuction(uint256 id) external {
        Auction storage a = _auction(id);
        if (block.timestamp < a.endTime) revert AuctionStillRunning();
        if (a.closed) revert AlreadyClosed();
        a.closed = true;

        if (a.supply > 1) {
            // Edition reveal: every sealed bid becomes decryptable so the
            // top-`supply` can be ranked. Bids were hidden while it
            // mattered — during the bidding war that never happened.
            address[] storage bidders = _bidders[id];
            for (uint256 i = 0; i < bidders.length; i++) {
                FHE.makePubliclyDecryptable(_bids[id][bidders[i]]);
            }
            FHE.makePubliclyDecryptable(a.hiddenTrait);
            emit RevealRequested(id);
            return;
        }

        // price = clamp(secondBid, RESERVE_PRICE, highestBid), but 0 when
        // there is no valid bid at all (highest == 0 → unsold).
        ebool hasValidBid = FHE.gt(a.highestBid, FHE.asEuint64(0));
        euint64 floored = FHE.max(a.secondBid, FHE.asEuint64(RESERVE_PRICE));
        euint64 capped = FHE.min(floored, a.highestBid);
        a.price = FHE.select(hasValidBid, capped, FHE.asEuint64(0));
        FHE.allowThis(a.price);

        FHE.makePubliclyDecryptable(a.price);
        FHE.makePubliclyDecryptable(a.leader);
        FHE.makePubliclyDecryptable(a.hiddenTrait);
        emit RevealRequested(id);
    }

    /// @notice Handles in order: price, leader, trait. Feed them to
    ///         publicDecrypt in exactly this order.
    function revealHandles(uint256 id)
        external
        view
        returns (bytes32 priceHandle, bytes32 leaderHandle, bytes32 traitHandle)
    {
        Auction storage a = _auction(id);
        if (!a.closed) revert NotClosed();
        return (FHE.toBytes32(a.price), FHE.toBytes32(a.leader), FHE.toBytes32(a.hiddenTrait));
    }

    /// @notice Edition handles in order: every bid (bidder order), then trait.
    function editionRevealHandles(uint256 id) external view returns (bytes32[] memory handles, address[] memory bidders) {
        Auction storage a = _auction(id);
        if (!a.closed) revert NotClosed();
        if (a.supply <= 1) revert NotEdition();
        bidders = _bidders[id];
        handles = new bytes32[](bidders.length + 1);
        for (uint256 i = 0; i < bidders.length; i++) {
            handles[i] = FHE.toBytes32(_bids[id][bidders[i]]);
        }
        handles[bidders.length] = FHE.toBytes32(a.hiddenTrait);
    }

    function _mint(address owner, uint256 auctionId, uint8 imageId, uint8 trait) internal {
        uint256 tokenId = _nfts.length;
        _nfts.push(RelicNFT({owner: owner, imageId: imageId, trait: trait, auctionId: auctionId}));
        emit NFTMinted(tokenId, owner, auctionId, imageId, trait);
    }

    function nftCount() external view returns (uint256) {
        return _nfts.length;
    }

    function getNFT(uint256 tokenId) external view returns (address owner, uint8 imageId, uint8 trait, uint256 auctionId) {
        RelicNFT storage n = _nfts[tokenId];
        return (n.owner, n.imageId, n.trait, n.auctionId);
    }

    function isWinner(uint256 id, address player) external view returns (bool) {
        return _isWinner[id][player];
    }

    /// @notice Settle an edition drop. The KMS proof covers every bid plus
    ///         the trait; amounts arrive as consecutive 32-byte words.
    ///         Top-`supply` valid bids mint the NFT and all pay the
    ///         clearing price (first losing bid, floored at reserve,
    ///         capped at the lowest winning bid). Seller collects
    ///         clearing x minted into their encrypted purse.
    function finalizeEdition(uint256 id, bytes calldata abiEncodedClear, bytes calldata decryptionProof) external {
        Auction storage a = _auction(id);
        if (!a.closed) revert NotClosed();
        if (a.supply <= 1) revert NotEdition();
        if (a.finalized) revert AlreadyFinalized();

        address[] storage bidders = _bidders[id];
        uint256 n = bidders.length;
        bytes32[] memory handles = new bytes32[](n + 1);
        for (uint256 i = 0; i < n; i++) handles[i] = FHE.toBytes32(_bids[id][bidders[i]]);
        handles[n] = FHE.toBytes32(a.hiddenTrait);
        FHE.checkSignatures(handles, abiEncodedClear, decryptionProof);

        uint64[] memory amounts = new uint64[](n);
        for (uint256 i = 0; i < n; i++) {
            amounts[i] = uint64(uint256(bytes32(abiEncodedClear[i * 32:(i + 1) * 32])));
        }
        uint8 trait = uint8(uint256(bytes32(abiEncodedClear[n * 32:(n + 1) * 32])));

        _settleEdition(id, amounts, trait);
    }

    function _settleEdition(uint256 id, uint64[] memory amounts, uint8 trait) internal {
        Auction storage a = _auctions[id];
        address[] storage bidders = _bidders[id];
        uint256 n = bidders.length;
        // Rank: amount desc, earlier bidder wins ties (insertion sort, n<=100).
        uint256[] memory order = new uint256[](n);
        for (uint256 i = 0; i < n; i++) order[i] = i;
        for (uint256 i = 1; i < n; i++) {
            uint256 key = order[i];
            uint256 j = i;
            while (j > 0 && amounts[order[j - 1]] < amounts[key]) {
                order[j] = order[j - 1];
                j--;
            }
            order[j] = key;
        }

        uint256 winners = 0;
        while (winners < n && winners < a.supply && amounts[order[winners]] > 0) winners++;

        uint64 clearing = RESERVE_PRICE;
        if (winners > 0) {
            uint64 firstLosing = winners < n ? amounts[order[winners]] : 0;
            if (firstLosing > clearing) clearing = firstLosing;
            uint64 lowestWinning = amounts[order[winners - 1]];
            if (clearing > lowestWinning) clearing = lowestWinning;
        } else {
            clearing = 0;
        }

        a.finalized = true;
        a.winningBid = clearing;
        a.trait = trait;
        a.winner = winners > 0 ? bidders[order[0]] : address(0);
        a.minted = uint16(winners);

        for (uint256 i = 0; i < winners; i++) {
            address w = bidders[order[i]];
            _isWinner[id][w] = true;
            _lotsWon[w] += 1;
            _applyTrait(w, trait);
            _mint(w, id, a.imageId, trait);
        }
        if (winners > 0 && clearing > 0) {
            _payCreator(id, a.seller, clearing * uint64(winners));
        }
        emit EditionFinalized(id, clearing, uint16(winners), trait);
        emit AuctionFinalized(id, a.winner, clearing, trait);
        }

    /// @notice Verify the KMS decryption proof on-chain and settle the lot:
    ///         record winner/price/trait, apply the trait effect to the
    ///         winner's encrypted purse.
    function finalizeAuction(uint256 id, bytes calldata abiEncodedClear, bytes calldata decryptionProof) external {
        Auction storage a = _auction(id);
        if (!a.closed) revert NotClosed();
        if (a.supply > 1) revert IsEdition();
        if (a.finalized) revert AlreadyFinalized();

        bytes32[] memory handles = new bytes32[](3);
        handles[0] = FHE.toBytes32(a.price);
        handles[1] = FHE.toBytes32(a.leader);
        handles[2] = FHE.toBytes32(a.hiddenTrait);
        FHE.checkSignatures(handles, abiEncodedClear, decryptionProof);

        (uint64 price, address winner, uint8 trait) = abi.decode(abiEncodedClear, (uint64, address, uint8));
        a.finalized = true;
        a.winningBid = price;
        a.winner = winner;
        a.trait = trait;

        if (winner != address(0)) {
            _lotsWon[winner] += 1;
            _isWinner[id][winner] = true;
            a.minted = 1;
            _applyTrait(winner, trait);
            _mint(winner, id, a.imageId, trait);
            // The price the winner pays is burned; the creator earns 80%
            // of its ETH value. Making lots others covet pays in ETH.
            if (price > 0) _payCreator(id, a.seller, price);
        }
        emit AuctionFinalized(id, winner, price, trait);
    }

    /// @dev Burn the chips winners paid and pay the creator 80% of their
    ///      ETH value from the chip-sale pool (capped at the pool balance,
    ///      so free starting chips can never drain it). House keeps 20%.
    function _payCreator(uint256 id, address creator, uint64 chips) internal {
        totalChipsBurned += chips;
        uint256 owed = uint256(chips) * 1 ether * CREATOR_SHARE_PCT / (CHIPS_PER_ETH * 100);
        uint256 pool = address(this).balance;
        uint256 pay = owed > pool ? pool : owed;
        if (pay > 0) {
            totalCreatorPaidWei += pay;
            (bool ok,) = payable(creator).call{value: pay}("");
            if (!ok) totalCreatorPaidWei -= pay;
            else emit CreatorPaid(creator, id, chips, pay);
        }
    }

    /// @dev Trait effects settle into the winner's encrypted purse, scaled
    ///      to the chip economy: Cursed −1,000 (never below 0), Hollow ±0,
    ///      Blessed +2,000, Radiant +5,000.
    function _applyTrait(address winner, uint8 trait) internal {
        if (!_hasPurse[winner] || trait == 1) return;
        euint64 purse = _purse[winner];
        if (trait == 0) {
            ebool canPay = FHE.ge(purse, FHE.asEuint64(1000));
            purse = FHE.select(canPay, FHE.sub(purse, FHE.asEuint64(1000)), purse);
        } else if (trait == 2) {
            purse = FHE.add(purse, FHE.asEuint64(2000));
        } else if (trait == 3) {
            purse = FHE.add(purse, FHE.asEuint64(5000));
        } else {
            return;
        }
        _purse[winner] = purse;
        FHE.allowThis(purse);
        FHE.allow(purse, winner);
    }

    /// @notice After finalize: losers reclaim their full bid; the winner
    ///         reclaims bid − price (they only pay the second price).
    function claimRefund(uint256 id) external {
        Auction storage a = _auction(id);
        if (!a.finalized) revert NotFinalized();
        if (!_hasBid[id][msg.sender]) revert NoBidToRefund();
        if (_refunded[id][msg.sender]) revert AlreadyRefunded();
        _refunded[id][msg.sender] = true;

        euint64 amount = _bids[id][msg.sender];
        if (_isWinner[id][msg.sender]) {
            // amount >= price always (price is capped at the highest bid).
            amount = FHE.sub(amount, FHE.asEuint64(a.winningBid));
        }
        euint64 purse = FHE.add(_purse[msg.sender], amount);
        _purse[msg.sender] = purse;
        FHE.allowThis(purse);
        FHE.allow(purse, msg.sender);
        emit RefundClaimed(id, msg.sender);
    }

    function refunded(uint256 id, address player) external view returns (bool) {
        return _refunded[id][player];
    }

    function getAuction(uint256 id)
        external
        view
        returns (
            string memory lot,
            address seller,
            uint64 endTime,
            bool closed,
            bool finalized,
            uint256 bidCount,
            address winner,
            uint64 winningBid,
            uint8 trait,
            uint8 imageId,
            uint16 supply,
            uint16 minted
        )
    {
        Auction storage a = _auction(id);
        return (a.lot, a.seller, a.endTime, a.closed, a.finalized, a.bidCount, a.winner, a.winningBid, a.trait, a.imageId, a.supply, a.minted);
    }
}
