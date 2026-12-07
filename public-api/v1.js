const changeCaseKeys = require("change-case-keys");
const { rateLimit } = require("express-rate-limit");
const { Router } = require("express");

const paginator = require("./knex-paginate");

const toClient = obj => changeCaseKeys(obj, "camelize");

const DOCUMENTS_TABLE = "documents";
const FIELDS = ["title", "date", "last_download", "source_name", "hash", "url", "type"];
const MAX_PER_PAGE = 100;

// a failing query answers 500 instead of crashing the process
const handle = fn => (req, res) =>
  Promise.resolve(fn(req, res)).catch(err => {
    console.error(`${req.method} ${req.originalUrl} failed:`, err.message);
    if (!res.headersSent) {
      res.status(500).send({ reason: "internal error" });
    }
  });

module.exports = ({ db }) => {
  const router = Router();

  router.use(rateLimit({ windowMs: 10 * 60 * 1000, limit: 100, standardHeaders: "draft-7", legacyHeaders: false }));

  /**
   * @swagger
   * /v1/sources:
   *    get:
   *      description: Lista dostępnych źródeł
   *      responses:
   *        '200':
   *          description: Tablica JSON dostępnych źródeł
   */
  router.get(
    "/sources",
    handle(async (req, res) => {
      const sources = await db(DOCUMENTS_TABLE)
        .distinct()
        .pluck("source_name");
      res.json(toClient(sources));
    })
  );

  /**
   * @swagger
   * /v1/documents:
   *    get:
   *      description: Wyszukiwarka dostępnych dokumentów
   *      parameters:
   *        - in: query
   *          name: search
   *          type: string
   *        - in: query
   *          name: type
   *          type: string
   *        - in: query
   *          name: dateFrom
   *          type: string
   *          description: Data w formacie RRRR-MM-DD
   *        - in: query
   *          name: dateTo
   *          type: string
   *          description: Data w formacie RRRR-MM-DD
   *        - in: query
   *          name: sourceName
   *          type: string
   *          description: Nazwa źródła (dostępne w /v1/sources)
   *        - in: query
   *          name: page
   *          type: int
   *          description: Numer strony paginacji
   *        - in: query
   *          name: perPage
   *          description: Liczba dokumentów zwracanych w stronie
   *          minimum: 1
   *          maximum: 100
   *          default: 20
   *        - in: query
   *          name: sortBy
   *          type: string
   *          description: "Sortowanie wg klucza: title, date, last_download, source_name, hash, url, type"
   *        - in: query
   *          name: sortDirection
   *          type: string
   *          description: Sposób sortowania
   *          enum:
   *            - ASC
   *            - DESC
   *      responses:
   *        '200':
   *          description: Lista znalezionych dokumentów
   */
  router.get(
    "/documents/",
    handle(async (req, res) => {
      const { search, dateFrom, dateTo, sourceName, hash, page, perPage, sortBy, sortDirection, type } = req.query;

      let query = db(DOCUMENTS_TABLE).select(...FIELDS);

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

      if (type) {
        query = query.where("type", "=", type);
      }

      // only known columns can be sorted on
      if (sortBy && FIELDS.includes(sortBy)) {
        query = query.orderBy(sortBy, String(sortDirection || "").toLowerCase() === "desc" ? "desc" : "asc");
      }

      const { pagination, data } = await paginator(db, query, {
        page: Math.max(1, parseInt(page, 10) || 1),
        perPage: Math.max(1, Math.min(parseInt(perPage, 10) || 20, MAX_PER_PAGE))
      });

      res.json(
        toClient({
          page: pagination.currentPage,
          totalPages: pagination.lastPage,
          data
        })
      );
    })
  );

  return router;
};
