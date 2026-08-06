/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./*.html",
    "./couch-play/*.html",
    "./couch-play/*.js",
    "./*.js"
  ],
  safelist: [
    { pattern: /^(bg|border|text|shadow)-(emerald|blue|cyan|purple|indigo|amber|orange|red|rose|slate|white)-(400|500)(\/(10|20|40|60))?$/ },
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}   