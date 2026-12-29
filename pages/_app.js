import "../styles/globals.css";
import "../styles/seller-tools.css";
import { SessionProvider } from "next-auth/react";
export default function App({ Component, pageProps }) {
  return (
    <SessionProvider session={pageProps.session} refetchOnWindowFocus={false}>
      <Component {...pageProps} />
    </SessionProvider>
  );
}
