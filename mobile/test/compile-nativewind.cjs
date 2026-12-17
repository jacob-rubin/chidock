const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

postcss([tailwindcss(require.resolve('../tailwind.config.js'))])
  .process('@tailwind base;\n@tailwind components;\n@tailwind utilities;\n', { from: undefined })
  .then(({ css }) => {
    process.stdout.write(css);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
