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
    uint64 public constant STARTING_CHIPS = 1000;
    uint64 public constant RESERVE_PRICE = 25;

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
        euint64 highestBid;
        euint64 secondBid;
        euint64 price; // computed at close: clamp(second, reserve, highest)
        eaddress leader;
        euint8 hiddenTrait;
    }

    Auction[] private _auctions;

    mapping(address => euint64) private _purse;
    mapping(address => bool) private _hasPurse;
    mapping(address => uint256) private _lotsWon;
    mapping(uint256 => mapping(address => euint64)) private _bids;
    mapping(uint256 => mapping(address => bool)) private _hasBid;
    mapping(uint256 => mapping(address => bool)) private _refunded;

    event PurseClaimed(address indexed player);
    event AuctionCreated(uint256 indexed id, string lot, address indexed seller, uint64 endTime);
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

    // ------------------------------------------------------------- auctions

    function createAuction(string calldata lot, uint64 durationSeconds) external returns (uint256 id) {
        if (bytes(lot).length == 0) revert EmptyLot();
        id = _auctions.length;
        Auction storage a = _auctions.push();
        a.lot = lot;
        a.seller = msg.sender;
        a.endTime = uint64(block.timestamp) + durationSeconds;
        a.trait = TRAIT_UNREVEALED;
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
        emit AuctionCreated(id, lot, msg.sender, a.endTime);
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

    /// @notice Verify the KMS decryption proof on-chain and settle the lot:
    ///         record winner/price/trait, apply the trait effect to the
    ///         winner's encrypted purse.
    function finalizeAuction(uint256 id, bytes calldata abiEncodedClear, bytes calldata decryptionProof) external {
        Auction storage a = _auction(id);
        if (!a.closed) revert NotClosed();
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
            _applyTrait(winner, trait);
        }
        emit AuctionFinalized(id, winner, price, trait);
    }

    /// @dev Trait effects settle into the winner's encrypted purse:
    ///      Cursed −50 (never below 0), Hollow ±0, Blessed +100, Radiant +250.
    function _applyTrait(address winner, uint8 trait) internal {
        if (!_hasPurse[winner] || trait == 1) return;
        euint64 purse = _purse[winner];
        if (trait == 0) {
            ebool canPay = FHE.ge(purse, FHE.asEuint64(50));
            purse = FHE.select(canPay, FHE.sub(purse, FHE.asEuint64(50)), purse);
        } else if (trait == 2) {
            purse = FHE.add(purse, FHE.asEuint64(100));
        } else if (trait == 3) {
            purse = FHE.add(purse, FHE.asEuint64(250));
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
        if (msg.sender == a.winner) {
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
            uint8 trait
        )
    {
        Auction storage a = _auction(id);
        return (a.lot, a.seller, a.endTime, a.closed, a.finalized, a.bidCount, a.winner, a.winningBid, a.trait);
    }
}
