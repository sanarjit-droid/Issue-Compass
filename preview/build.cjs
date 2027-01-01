const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
// Use the compiler already installed with the pinned Forge CLI.
const ts = (() => {
  try { return require("typescript"); }
  catch { return createRequire(require.resolve("@forge/cli/package.json"))("typescript"); }
})();
const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");
function compile(file) {
  return ts.transpileModule(read(file), {
    fileName: "source.jsx",
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
}

function runtime() {
  const modules = ["../src/insights.mjs", "../src/jira.mjs", "fixtures.jsx", "../src/index.jsx"];
  return modules.map(file => {
    const name = "./" + path.basename(file);
    return 'modules[' + JSON.stringify(name) + '] = {};\n' +
      '(function(exports,require){\n' + compile(file) +
      '\n})(modules[' + JSON.stringify(name) + '], key => modules[key]);\n';
  }).join("\n");
}
module.exports = { runtime };

if (require.main === module) {
  const scripts = ["react", "react-dom"].map(name => {
    const dir = path.dirname(require.resolve(name + "/package.json"));
    const license = fs.readFileSync(path.join(dir, "LICENSE"), "utf8");
    const source = fs.readFileSync(path.join(dir, "umd", name + ".production.min.js"), "utf8");
    return "/*\n" + license + "\n*/\n" + source;
  });
  scripts.push('const modules = {react: React, "react-dom/client": ReactDOM};\n' + runtime());
  const html = read("shell.html").replace("<!--SCRIPTS-->", () =>
    scripts.map(s => "<script>" + s.replaceAll("</script", "<\\/script") + "</script>").join("\n"));
  fs.writeFileSync(path.join(__dirname, "Issue-Compass-Preview.html"), html);
}
