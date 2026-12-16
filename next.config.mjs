/** @type {import('next').NextTarget} */
const nextConfig = {
  poweredByHeader: false,
  eslint: {ignoreDuringBuilds:true}, experimental: {cpus: 2},
};

export default nextConfig;