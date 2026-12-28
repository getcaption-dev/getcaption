import GoogleProvider from "next-auth/providers/google";

export function authReady() {
  const e = process.env;
  return Boolean(
    e.NEXTAUTH_SECRET?.length >= 32 &&
    e.GOOGLE_CLIENT_ID &&
    e.GOOGLE_CLIENT_SECRET &&
    e.NEXTAUTH_URL &&
    (e.NEXTAUTH_URL.startsWith("https://") ||
      /^http:\/\/localhost:\d+$/.test(e.NEXTAUTH_URL)),
  );
}

export const authOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      checks: ["pkce", "state"],
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      return (
        account?.provider === "google" &&
        profile?.email_verified === true &&
        !!profile.sub
      );
    },
    async session({ session, token }) {
      session.user.id = token.sub;
      return session;
    },
  },
};
