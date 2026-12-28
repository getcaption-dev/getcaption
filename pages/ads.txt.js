import { publisher } from "../lib/publisher.mjs";
export async function getServerSideProps({ res }) {
  const client = publisher;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  if (/^ca-pub-\d{16}$/.test(client))
    res.end("google.com, " + client.slice(3) + ", DIRECT, f08c47fec0942fa0\n");
  else {
    res.statusCode = 404;
    res.end("");
  }
  return { props: {} };
}
export default function Ads() {
  return null;
}
