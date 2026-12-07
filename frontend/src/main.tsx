import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import "./index.css";
import App from "./App";
import { configurarApiClient } from "@/services/api/client";
import { encerrarSessaoExpirada, lerToken } from "@/services/api/sessao";

configurarApiClient({
  obterToken: lerToken,
  aoExpirarSessao: () => encerrarSessaoExpirada(),
  aoDemorar: () => toast("Acordando o servidor, isso leva até 1 minuto."),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
