/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./layout.liquid",
    "./sections/**/*.liquid",
    "./snippets/**/*.liquid",
    "./assets/js/**/*.js",
    "!./assets/js/taste.js",
    "!./assets/js/Taste.js",
    "!./assets/js/theme-template.js",
    "!./assets/js/*.bundle.js",
    "!./assets/js/*.min.js"
  ],
  theme: {
    extend: {
      screens: {
        'xs': '480px'
      },
      boxShadow: {
        'huge': '0 20px 50px rgba(0, 0, 0, 0.08)'
      },
      colors: {
        'primary': "var(--color-primary, #D54612)",
        'secondary': "var(--color-secondary, #529385)",
        'discrimination': "var(--color-discrimination, #FFC266)",
        'accent': "var(--color-discrimination, #FFC266)",
        'font-light': 'var(--text-color, #160803)',
        'font-secondary': 'var(--text-color-secondary, #FFFFFF)',
        'text-secondary': 'var(--text-color-secondary, #FFFFFF)',
        'light-bg': 'var(--color-background, #FFF9DD)',
        'subtle-bg': 'var(--color-background-subtle, #FFFFFF)',
        'background': 'var(--color-background, #FFF9DD)',
        'card-bg': 'var(--color-background-subtle, #FFFFFF)'
      },
      fontSize: {
        "fluid-sm": "clamp(0.875rem, 0.8rem + 0.3vw, 1rem)",
        "fluid-md": "clamp(1rem, 0.95rem + 0.4vw, 1.25rem)",
        "fluid-lg": "clamp(1.25rem, 1.1rem + 0.6vw, 1.75rem)"
      }
    }
  },
  plugins: []
};