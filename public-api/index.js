const express = require("express");
const knex = require("knex");
const morgan = require("morgan");
const path = require("path");
const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

const PORT = process.env.PORT || 5000;

const createV1 = require("./v1");

const specs = swaggerJsdoc({
  definition: {
    swagger: "2.0",
    info: {
      title: "OtwartePaństwo API",
      description: "API jest limitowane do 100 zapytań w ciągu 10 minut z tego samego hosta.",
      version: "1.0.0"
    },
    basePath: "/public-api/"
  },
  apis: [path.join(__dirname, "v1.js")]
});

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const createDB = async () => {
  const db = knex({
    client: "pg",
    connection: {
      host: process.env.POSTGRES_HOST || "db",
      database: process.env.POSTGRES_DB,
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD
    }
  });

  // the port can be open before postgres finishes its first-run init, so retry for a while
  for (let attempt = 1; ; attempt++) {
    try {
      await db.raw("select 1 + 1 as result");
      return db;
    } catch (e) {
      if (attempt >= 30) {
        throw e;
      }
      console.warn(`database not ready (${e.message}), retrying...`);
      await sleep(2000);
    }
  }
};

const init = async () => {
  const app = express();
  const db = await createDB();

  // setup
  app.use(morgan("combined"));
  app.use(express.json());
  // requests arrive via nginx (and Caddy) on private docker networks: trust those hops so the rate limit
  // sees the real client address from X-Forwarded-For instead of the proxy address
  app.set("trust proxy", "loopback, linklocal, uniquelocal");

  // v1 api
  app.use("/v1", createV1({ db }));

  // docs
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(specs));

  app.listen(PORT, () => {
    console.log(`listening on ${PORT}`);
  });
};

init().catch(err => {
  console.error("public-api failed to start:", err);
  process.exit(1);
});
