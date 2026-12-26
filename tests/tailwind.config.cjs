// Tailwind settings for vendor/tailwind.css, the stylesheet index.html loads.
// After adding or changing Tailwind classes in index.html or a script, build it again from tests/:  npm run build:css
// `npm run test:unit` fails while the built file is out of date.
//
// Palette. Tailwind's stock palettes are remapped so the
// thousands of class strings generated in app.js inherit the new look:
//   slate/gray/zinc/neutral/stone, Apple greys
//   blue/indigo/sky/violet/purple/teal/cyan, one blue accent
const root = require('node:path').resolve(__dirname, '..').replace(/\\/g, '/');
const ink = { 50: '#f5f5f7', 100: '#ebebf0', 200: '#d2d2d7', 300: '#b0b0b5', 400: '#86868b', 500: '#6e6e73', 600: '#515154', 700: '#424245', 800: '#2c2c2e', 900: '#1d1d1f', 950: '#000000' };
const violet = { 50: '#eef5fe', 100: '#d9e9fc', 200: '#b3d3f9', 300: '#7fb6f4', 400: '#4596ec', 500: '#147ce5', 600: '#0071e3', 700: '#0066cc', 800: '#0051a2', 900: '#003f80', 950: '#002a57' };
const leaf = { 50: '#edfbf1', 100: '#d3f5dd', 200: '#a8eabb', 300: '#6fd98f', 400: '#3ccb67', 500: '#28b14f', 600: '#248a3d', 700: '#1b7535', 800: '#185d2d', 900: '#154d27', 950: '#072a13' };
const brass = { 50: '#fff8e6', 100: '#ffefc2', 200: '#ffe08a', 300: '#ffd060', 400: '#f5c542', 500: '#d9a000', 600: '#b07f00', 700: '#8a6300', 800: '#6b4d00', 900: '#563e00', 950: '#2e2100' };
const bronze = { 50: '#faf4ef', 100: '#f2e3d6', 200: '#e4c6ad', 300: '#d3a37f', 400: '#c98a5b', 500: '#a0653a', 600: '#85522f', 700: '#6b4227', 800: '#573622', 900: '#482e1e', 950: '#26170e' };
const font = ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'];

module.exports = {
    content: [`${root}/index.html`, `${root}/*.js`],
    safelist: ['text-purple-600', 'text-blue-600'], // put together in app.js (formatRadio)
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                slate: ink, gray: ink, zinc: ink, neutral: ink, stone: ink,
                blue: violet, indigo: violet, sky: violet, violet, purple: violet, teal: violet, cyan: violet,
                green: leaf, emerald: leaf, amber: brass, yellow: brass, orange: bronze,
                ink
            },
            fontFamily: { sans: font, display: font, mono: font },
            borderRadius: { sm: '6px', DEFAULT: '8px', md: '10px', lg: '12px', xl: '14px', '2xl': '18px', '3xl': '22px' },
            boxShadow: {
                sm: '0 1px 0 rgba(0, 0, 0,0.05)',
                DEFAULT: '0 1px 2px rgba(0, 0, 0,0.08)',
                md: '0 6px 16px -8px rgba(0, 0, 0,0.25)',
                lg: '0 12px 28px -14px rgba(0, 0, 0,0.35)',
                xl: '0 18px 40px -18px rgba(0, 0, 0,0.45)',
                '2xl': '0 28px 60px -24px rgba(0, 0, 0,0.55)',
                inner: 'inset 0 1px 2px rgba(0, 0, 0,0.06)'
            }
        }
    }
};
