import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./styles.css";

async function bootstrap(): Promise<void> {
  if (import.meta.env.VITE_MOCK_API === "true") {
    const { installMockApi } = await import("./mock-api.js");
    installMockApi();
  }
  const rootElement = document.getElementById("root");
  if (rootElement) {
    createRoot(rootElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

void bootstrap();
