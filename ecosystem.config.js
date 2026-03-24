module.exports = {
  apps: [
    {
      name: "solosass",
      script: "server.js",
      cwd: "/www/wwwroot/solo.ai80.vip",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "0.0.0.0",
      },
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      error_file: "/www/wwwroot/solo.ai80.vip/logs/pm2-error.log",
      out_file: "/www/wwwroot/solo.ai80.vip/logs/pm2-out.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
    },
  ],
};
