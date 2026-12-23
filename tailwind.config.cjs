/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './ball.html',
    './toast.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        paper: '#F7F6F2',
        surface: '#FFFFFF',
        border: '#E7E5DF',
        ink: '#1F1F1D',
        muted: '#6E6C66',
        accent: '#4F46E5',
      },
      fontFamily: {
        sans: ['"Microsoft YaHei UI"', '"PingFang SC"', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
