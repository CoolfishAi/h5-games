import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PlayerApp } from "./PlayerApp.js";

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <PlayerApp />
    </StrictMode>,
  );
}
