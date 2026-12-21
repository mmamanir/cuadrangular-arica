const config = {
  async redirects() {
    // Never send an old rehearsal bookmark to the official controls.
    return [
      { source: "/ensayo/:path*", destination: "/", permanent: false },
      { source: "/demo/:path*", destination: "/", permanent: false },
      ...[{ key: "practice", value: "1" }, { key: "mode", value: "practice|demo" }].map(query => ({
        source: "/:page(jugador|foto|organizador|administrador|en-vivo)",
        has: [{ type: "query", ...query }],
        destination: "/",
        permanent: false,
      })),
    ];
  },
  serverExternalPackages: ["better-auth", "pg"],
  outputFileTracingExcludes: { "/*": [".data/**", ".env*"] },
};
export default config;
