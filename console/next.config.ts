import type { NextConfig } from 'next';

const config: NextConfig = {
  /* The console reads live operational data and every page is per-person, so
     nothing here is statically rendered or cached at the edge. A cached Today
     is a Today that is wrong. */
  experimental: { staleTimes: { dynamic: 0, static: 0 } },
};

export default config;
