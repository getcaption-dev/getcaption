import NextDocument, { Html, Head, Main, NextScript } from "next/document";
import { publisher } from "../lib/publisher.mjs";
export default class Document extends NextDocument {
  render() {
    return (
      <Html lang={this.props.__NEXT_DATA__.props.pageProps?.lang || "en"}>
        <Head>
          <meta name="google-adsense-account" content={publisher} />
          <link
            rel="icon"
            type="image/png"
            sizes="192x192"
            href="/getcaption-icon.png"
          />
          <link rel="apple-touch-icon" href="/getcaption-icon.png" />
        </Head>
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
