const express = require("express");
const jwksRsa = require("jwks-rsa");
const { expressjwt } = require("express-jwt");
const knex = require("knex");
const moment = require("moment");
const morgan = require("morgan");
const changeCaseKeys = require("change-case-keys");
const multer = require("multer");
const path = require("path");

const paginator = require("./knex-paginate");
const simpleCrud = require("./simple-crud");

const DOCUMENTS_TABLE = "documents";
const REGIONAL_DOCUMENTS_TABLE = "documents_regional";
const BULLETIN_DOCUMENTS_TABLE = "documents_bulletin";
const SUBSCRIPTIONS_TABLE = "subscriptions";
const PORT = process.env.PORT || 4000;
const MAX_PER_PAGE = 100;
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map(email => email.trim().toLowerCase())
  .filter(Boolean);

const toClient = obj => changeCaseKeys(obj, "camelize");
const toDB = obj => changeCaseKeys(obj, "underscored");

// image uploads for articles (admin only): keep the original extension so nginx serves a proper content type
const ALLOWED_UPLOAD_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];
const upload = multer({
  storage: multer.diskStorage({
    destination: "/data/uploads/",
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      cb(
        null,
        `${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 10)}${ext}`
      );
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    cb(null, ALLOWED_UPLOAD_EXTENSIONS.includes(ext) && /^image\//.test(file.mimetype));
  }
});

const isAuthConfigured = Boolean(process.env.AUTH0_DOMAIN && process.env.AUTH0_CLIENTID);

// Auth0 id_token check; without Auth0 config every protected route answers 503 instead of crashing
const checkJwt = isAuthConfigured
  ? expressjwt({
      secret: jwksRsa.expressJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 5,
        jwksUri: `https://${process.env.AUTH0_DOMAIN}/.well-known/jwks.json`
      }),
      audience: process.env.AUTH0_CLIENTID,
      issuer: `https://${process.env.AUTH0_DOMAIN}/`,
      algorithms: ["RS256"]
    })
  : (req, res) => res.status(503).send({ reason: "authentication is not configured" });

const getEmail = req => (req.auth && req.auth.email ? String(req.auth.email).toLowerCase() : null);

// write access to articles/uploads: logged in AND listed in ADMIN_EMAILS (the client-side check alone is not enough)
const requireAdmin = [
  checkJwt,
  (req, res, next) => {
    const email = getEmail(req);
    if (email && ADMIN_EMAILS.includes(email)) {
      return next();
    }
    res.status(403).send({ reason: "admin only" });
  }
];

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

// wraps a promise-returning handler so a failing query answers 500 instead of crashing the process
const handle = fn => (req, res) =>
  Promise.resolve(fn(req, res)).catch(err => {
    console.error(`${req.method} ${req.originalUrl} failed:`, err.message);
    if (!res.headersSent) {
      res.status(500).send({ reason: "internal error" });
    }
  });

const parsePage = page => Math.max(1, parseInt(page, 10) || 1);
const parsePerPage = perPage => Math.max(1, Math.min(parseInt(perPage, 10) || 20, MAX_PER_PAGE));

// only listed columns can be sorted on; direction is asc/desc
const applySort = (query, fields, sortBy, sortDirection) => {
  if (!sortBy || !fields.includes(sortBy)) {
    return query;
  }
  const direction = String(sortDirection || "").toLowerCase() === "desc" ? "desc" : "asc";
  return query.orderBy(sortBy, direction);
};

const applyCommonFilters = (db, query, { hash, dateFrom, dateTo, sourceName, search }) => {
  if (hash) {
    query = query.where("hash", "=", hash);
  }
  if (dateFrom) {
    query = query.where("date", ">", dateFrom);
  }
  if (dateTo) {
    query = query.where("date", "<", dateTo);
  }
  if (sourceName) {
    query = query.where("source_name", "=", sourceName);
  }
  if (search) {
    query = query.where(db.raw("content_lower LIKE ?", [`%${String(search).toLowerCase()}%`]));
  }
  return query;
};

const sendPage = async (db, query, { page, perPage }, res) => {
  const { pagination, data } = await paginator(db, query, { page: parsePage(page), perPage: parsePerPage(perPage) });
  res.json(
    toClient({
      page: pagination.currentPage,
      totalPages: pagination.lastPage,
      data
    })
  );
};

const init = async () => {
  const app = express();
  const db = await createDB();

  // setup
  app.use(morgan("combined"));
  app.use(express.json());

  app.get("/health-check", (req, res) => {
    res.send("ok");
  });

  // articles (public read, admin write)
  app.use(
    simpleCrud({
      basePath: "/articles",
      collection: "articles",
      fields: ["title", "date", "content"],
      fieldFormatters: { date: value => moment(value).format("YYYY-MM-DD") },
      db,
      authMiddleware: requireAdmin
    })
  );

  // distinct values of one column; a fresh query builder per request (knex builders are mutable)
  const distinctValues = (table, column) =>
    handle(async (req, res) => {
      const values = await db(table)
        .distinct()
        .pluck(column);
      res.json(toClient(values));
    });

  app.get("/regional/keywords", distinctValues(REGIONAL_DOCUMENTS_TABLE, "keywords"));
  app.get("/regional/publishers", distinctValues(REGIONAL_DOCUMENTS_TABLE, "publisher"));

  app.get("/general/source-names", distinctValues(DOCUMENTS_TABLE, "source_name"));
  app.get("/regional/source-names", distinctValues(REGIONAL_DOCUMENTS_TABLE, "source_name"));

  app.get("/general/type-names", distinctValues(DOCUMENTS_TABLE, "type"));
  app.get("/regional/type-names", distinctValues(REGIONAL_DOCUMENTS_TABLE, "type"));
  app.get("/bulletin/type-names", distinctValues(BULLETIN_DOCUMENTS_TABLE, "type"));
  app.get("/bulletin/orderer-names", distinctValues(BULLETIN_DOCUMENTS_TABLE, "orderer_name"));
  app.get("/bulletin/orderer-locations", distinctValues(BULLETIN_DOCUMENTS_TABLE, "orderer_location"));
  app.get("/bulletin/orderer-regions", distinctValues(BULLETIN_DOCUMENTS_TABLE, "orderer_region"));

  // documents
  app.get(
    "/general/documents/",
    handle(async (req, res) => {
      const { type, sortBy, sortDirection } = req.query;
      const fields = ["title", "date", "last_download", "source_name", "hash", "url", "type"];

      let query = applyCommonFilters(db, db(DOCUMENTS_TABLE).select(...fields), req.query);

      if (type) {
        query = query.where("type", "=", type);
      }

      query = applySort(query, fields, sortBy, sortDirection);

      await sendPage(db, query, req.query, res);
    })
  );

  // regional documents
  app.get(
    "/regional/documents",
    handle(async (req, res) => {
      const { sortBy, sortDirection, publisher, keywords } = req.query;
      const fields = ["title", "date", "last_download", "source_name", "hash", "url", "type", "publisher", "keywords"];

      let query = applyCommonFilters(db, db(REGIONAL_DOCUMENTS_TABLE).select(...fields), req.query);

      if (keywords) {
        // keywords is a TEXT[] column
        query = query.whereRaw("? = ANY(keywords)", [keywords]);
      }

      if (publisher) {
        query = query.where("publisher", "=", publisher);
      }

      query = applySort(query, fields, sortBy, sortDirection);

      await sendPage(db, query, req.query, res);
    })
  );

  // bulletin documents
  app.get(
    "/bulletin/documents",
    handle(async (req, res) => {
      const { sortBy, sortDirection, type, ordererName, ordererLocation, ordererRegion } = req.query;

      const fields = [
        "title",
        "date",
        "last_download",
        "source_name",
        "hash",
        "url",
        "type",
        "orderer_name",
        "orderer_location",
        "orderer_region",
        "ref_num"
      ];

      // bulletin has a single source, so sourceName is not a filter here
      let query = applyCommonFilters(db, db(BULLETIN_DOCUMENTS_TABLE).select(...fields), {
        ...req.query,
        sourceName: undefined
      });

      if (type) {
        query = query.where("type", "=", type);
      }

      if (ordererName) {
        query = query.where("orderer_name", "=", ordererName);
      }

      if (ordererLocation) {
        query = query.where("orderer_location", "=", ordererLocation);
      }

      if (ordererRegion) {
        query = query.where("orderer_region", "=", ordererRegion);
      }

      query = applySort(query, fields, sortBy, sortDirection);

      await sendPage(db, query, req.query, res);
    })
  );

  // subscriptions (protected api)
  app.get(
    "/subscriptions",
    checkJwt,
    handle(async (req, res) => {
      const email = getEmail(req);

      if (!email) {
        return res.status(400).send({ reason: "`email` missing" });
      }

      const subscriptions = await db(SUBSCRIPTIONS_TABLE)
        .select()
        .where({ email });

      res.json(toClient(subscriptions));
    })
  );

  app.post(
    "/subscriptions",
    checkJwt,
    handle(async (req, res) => {
      const email = getEmail(req);
      const { search, documentSource } = req.body || {};

      if (!email) {
        return res.status(400).send({ reason: "`email` missing" });
      }

      if (!search && !documentSource) {
        return res.status(400).send({ reason: "`search` and `documentSource` missing" });
      }

      await db(SUBSCRIPTIONS_TABLE).insert(
        toDB({
          email,
          searchPhrase: search,
          documentSource,
          lastNotify: moment().format("YYYY-MM-DD")
        })
      );

      res.send({ ok: true });
    })
  );

  app.delete(
    "/subscriptions",
    checkJwt,
    handle(async (req, res) => {
      const email = getEmail(req);
      const { search, documentSource } = req.body || {};

      if (!email) {
        return res.status(400).send({ reason: "`email` missing" });
      }

      if (!search && !documentSource) {
        return res.status(400).send({ reason: "`search` and `documentSource` missing" });
      }

      await db(SUBSCRIPTIONS_TABLE)
        .where(search ? toDB({ email, searchPhrase: search }) : toDB({ email, documentSource }))
        .del();

      res.send({ ok: true });
    })
  );

  // uploads (admin only, images only)
  app.post("/upload", requireAdmin, upload.single("asset"), (req, res) => {
    if (!req.file) {
      return res.status(400).send({ reason: "expected one image file (png, jpg, gif, webp) up to 5 MB" });
    }
    res.send({ filePath: `/uploads/${req.file.filename}` });
  });

  // auth and upload errors (express-jwt raises UnauthorizedError, multer raises MulterError)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // UnauthorizedError: bad/missing token; SigningKeyNotFoundError: token signed with an unknown key
    if (err.name === "UnauthorizedError" || err.name === "SigningKeyNotFoundError") {
      return res.status(401).send({ reason: "invalid or missing token" });
    }
    if (err.name === "MulterError") {
      return res.status(400).send({ reason: err.message });
    }
    console.error(`${req.method} ${req.originalUrl} failed:`, err);
    res.status(500).send({ reason: "internal error" });
  });

  // start
  app.listen(PORT, () => {
    console.log(`listening on ${PORT}`);
  });
};

init().catch(err => {
  console.error("api failed to start:", err);
  process.exit(1);
});
