import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Toaster } from "sonner";
import { AlertTriangle } from "lucide-react";
import { initStore, useStore, selectWrongNetwork } from "./store/useStore";
import { Background } from "./components/effects/Effects";
import { Footer, Header } from "./components/layout/Header";
import { CreateAuctionModal } from "./components/auction/CreateAuction";
import { PrivacyModal } from "./components/vault/PrivacyModal";
import { Lobby } from "./pages/Lobby";
import { Hall } from "./pages/Hall";
import { AuctionDetail } from "./pages/AuctionDetail";
import { Vault } from "./pages/Vault";

export default function App() {
  const route = useStore((s) => s.route);
  const wrongNetwork = useStore(selectWrongNetwork);
  const switchNetwork = useStore((s) => s.switchNetwork);
  const demoMode = useStore((s) => s.demoMode);

  useEffect(() => initStore(), []);

  const pageKey = route.name === "auction" ? `auction-${route.id}` : route.name;

  return (
    <div className="grain relative flex min-h-dvh flex-col">
      <Background />
      <Header />
      {wrongNetwork && (
        <div className="relative z-30 border-b border-[#ff6b7a]/30 bg-[#ff6b7a]/10 px-4 py-2.5 text-center text-sm font-semibold text-[#ffb3ba]">
          <AlertTriangle size={15} className="mr-1.5 inline" />
          Wrong network — VEILBID lives on Sepolia.{" "}
          <button onClick={() => void switchNetwork()} className="underline underline-offset-4 hover:text-white">Switch now</button>
        </div>
      )}
      {demoMode && (
        <div className="relative z-30 border-b border-[#f5c451]/20 bg-[#f5c451]/8 px-4 py-2 text-center text-xs font-semibold text-[#ffd98a]">
          Demo mode — local simulation with a 5-minute Cursed Crown auction. Flip it off in the header for on-chain Sepolia play.
        </div>
      )}
      <div className="relative z-10 flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={pageKey}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
          >
            {route.name === "lobby" && <Lobby />}
            {route.name === "hall" && <Hall />}
            {route.name === "auction" && <AuctionDetail id={route.id} />}
            {route.name === "vault" && <Vault />}
          </motion.div>
        </AnimatePresence>
      </div>
      <Footer />
      <CreateAuctionModal />
      <PrivacyModal />
      <Toaster
        theme="dark"
        position="bottom-center"
        toastOptions={{
          style: {
            background: "#121527",
            border: "1px solid rgba(148,155,255,0.25)",
            color: "#eef0ff",
            borderRadius: "16px",
          },
        }}
      />
    </div>
  );
}
