const path = require("path");
const webpack = require("webpack");
const CopyPlugin = require("copy-webpack-plugin");

const DIST = path.resolve(__dirname, "dist");
const IS_DEV = process.env.NODE_ENV === "development";

module.exports = {
  mode: IS_DEV ? "development" : "production",

  entry: "./src/index",

  output: {
    path: DIST,
    publicPath: "/",
    filename: "bundle.js",
    chunkFilename: "[name].[contenthash:8].bundle.js",
    // keep hand-maintained files (index.html, assets/) that live next to the build output
    clean: false
  },

  plugins: [
    new webpack.DefinePlugin({
      "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV),
      "process.env.AUTH0_DOMAIN": JSON.stringify(process.env.AUTH0_DOMAIN),
      "process.env.AUTH0_CLIENTID": JSON.stringify(process.env.AUTH0_CLIENTID),
      "process.env.AUTH0_REDIRECT": JSON.stringify(process.env.AUTH0_REDIRECT),
      "process.env.ADMIN_EMAILS": JSON.stringify(process.env.ADMIN_EMAILS),
      "process.env.COURTS_URL": JSON.stringify(process.env.COURTS_URL)
    }),
    // pdf.js runs its parser in a web worker loaded from /pdf.worker.min.mjs (see document-preview.js)
    new CopyPlugin({
      patterns: [{ from: require.resolve("pdfjs-dist/build/pdf.worker.min.mjs"), to: "pdf.worker.min.mjs" }]
    })
  ],

  performance: { hints: false },

  module: {
    rules: [
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader"]
      },
      {
        test: /\.(png|woff|woff2|eot|ttf|svg)$/,
        type: "asset/inline"
      },
      {
        test: /\.js$/,
        exclude: /node_modules/,
        loader: "babel-loader"
      }
    ]
  }
};
