const path = require("node:path");
const repositoryRoot = path.resolve(__dirname, "../..");
/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/graphics/schools": ["./public/graphics/legacy/**/*"],
  },
  outputFileTracingRoot: repositoryRoot,
  turbopack: {
    root: repositoryRoot,
  },
};

module.exports = nextConfig;
