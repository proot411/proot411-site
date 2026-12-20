import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "./routes";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Browser entry: the shared route tree inside a history router. */
export default function App() {
  return (
    <BrowserRouter basename={BASE}>
      <AppRoutes />
    </BrowserRouter>
  );
}
