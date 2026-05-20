import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  transpilePackages: ["@fabulo/db", "@fabulo/ui", "@fabulo/query"],
};

export default config;
