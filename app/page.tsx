"use client";

import { useState } from "react";

const GIWA_CHAIN_ID = 91342;
const TAMM_ADDRESS = "0x10B3Cc2fc981277Ada576891CF649D0ABA768B06";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }
}

export default function Home() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState("Wallet not connected");

  async function connectWallet() {
    if (!window.ethereum) {
      setStatus("No injected wallet found. Open this site in a wallet-enabled browser.");
      return;
    }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const rawChain = await window.ethereum.request({ method: "eth_chainId" }) as string;
      const id = Number(BigInt(rawChain));
      setAccount(accounts[0] ?? "");
      setChainId(id);
      setStatus(id === GIWA_CHAIN_ID ? "Connected to GIWA Sepolia" : "Wallet connected — switch to GIWA Sepolia");
    } catch {
      setStatus("Wallet connection was cancelled or failed.");
    }
  }

  return (
    <main className="shell">
      <nav className="nav">
        <a className="brand" href="/">PLAY<span>SWAP</span></a>
        <div className="navRight">
          <span className="network"><i /> GIWA SEPOLIA</span>
          <button className="connect" onClick={connectWallet}>{account ? account.slice(0, 6) + "..." + account.slice(-4) : "Connect wallet"}</button>
        </div>
      </nav>

      <section className="hero">
        <div className="eyebrow">DECENTRALIZED EXCHANGE · TESTNET</div>
        <h1>Swap at the<br/><span>speed of play.</span></h1>
        <p>A simple trading interface built for the GIWA Sepolia ecosystem.</p>
      </section>

      <section className="workspace">
        <div className="swapCard">
          <div className="cardTop"><div><span className="eyebrow">PLAYGROUND</span><h2>Swap</h2></div><span className="testTag">TESTNET</span></div>
          <div className="assetBox">
            <div className="assetLabel">You pay</div>
            <div className="assetRow"><input aria-label="Amount to pay" placeholder="0.0" inputMode="decimal" disabled/><button className="token">ETH <span>⌄</span></button></div>
            <div className="assetFoot">Native gas asset · GIWA Sepolia</div>
          </div>
          <div className="switchIcon">↓</div>
          <div className="assetBox">
            <div className="assetLabel">You receive</div>
            <div className="assetRow"><input aria-label="Amount to receive" placeholder="0.0" disabled/><button className="token">TAMM <span>⌄</span></button></div>
            <div className="assetFoot">Token: {TAMM_ADDRESS.slice(0, 8)}…{TAMM_ADDRESS.slice(-6)}</div>
          </div>
          <button className="swapButton" disabled>Swap coming after route verification</button>
          <p className="notice">Trading is disabled while the Ammora deployment, quote-asset policy and supported route are being verified.</p>
        </div>

        <aside className="infoCard">
          <span className="eyebrow">NETWORK STATUS</span>
          <h3>{chainId === GIWA_CHAIN_ID ? "GIWA Sepolia detected" : "Connect to get started"}</h3>
          <p>{status}</p>
          <div className="divider"/>
          <div className="detail"><span>Chain ID</span><strong>91342</strong></div>
          <div className="detail"><span>SDK</span><strong>Ammora 0.3.9</strong></div>
          <div className="detail"><span>Quote asset</span><strong>Not yet verified</strong></div>
          <div className="detail"><span>Trading</span><strong className="pending">Disabled</strong></div>
        </aside>
      </section>

      <footer><span>PLAY SWAP</span><span>GIWA SEPOLIA TESTNET · NOT FOR REAL FUNDS</span></footer>
    </main>
  );
}
