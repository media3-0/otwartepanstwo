const config = require("./webpack.common");
const path = require("path");

const DIST = path.resolve(__dirname, "dist");

module.exports = Object.assign({}, config, {
  devServer: {
    static: { directory: DIST },
    devMiddleware: { publicPath: "/" },
    port: 3000,
    host: "0.0.0.0", // for docker
    historyApiFallback: true
  },
  devtool: "source-map"
});
