const React = require("react");
const autoBind = require("react-autobind");
const { Document, Page, pdfjs } = require("react-pdf");
require("react-pdf/dist/Page/TextLayer.css");
require("react-pdf/dist/Page/AnnotationLayer.css");

// worker file is copied into dist by webpack (copy-webpack-plugin, webpack.common.js)
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
const queryString = require("query-string");

const { WrappedSpinner } = require("./loader");

const { buildPdfUrl, formatDate, removeNullKeys } = require("./utils");

const escapeHtml = text =>
  String(text).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

const escapeRegExp = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// react-pdf's customTextRenderer returns an HTML string: escape the PDF text and wrap search hits in <mark>
const highlightHtml = (str, search) => {
  if (!search) {
    return escapeHtml(str);
  }
  return String(str)
    .split(new RegExp(`(${escapeRegExp(search)})`, "gi"))
    .map((part, idx) => (idx % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join("");
};

class SearchPanel extends React.Component {
  constructor(props) {
    super(props);
    autoBind(this);

    this.state = { searchWord: this.props.searchFromUrl, results: [] };
  }

  componentWillReceiveProps(nextProps) {
    if (this.props.pagesContent !== nextProps.pagesContent) {
      this.handleSearch(nextProps);
    }
  }

  setSearch(value) {
    this.setState({ searchWord: value });
  }

  handleSearch(props) {
    const ownProps = props || this.props;
    const { pagesContent } = ownProps;
    const { searchWord } = this.state;
    const normalizedSearchWord = searchWord ? searchWord.toLowerCase() : "";

    ownProps.setSearchHighlight(searchWord);

    if (!normalizedSearchWord || !pagesContent) {
      this.setState({ results: [] });
      return;
    }

    const escapedSearchWord = normalizedSearchWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const res = Object.keys(pagesContent).reduce((acc, pageNum) => {
      const pageContent = pagesContent[pageNum];
      if (pageContent.includes(normalizedSearchWord)) {
        const count = (pageContent.match(new RegExp(escapedSearchWord, "gi")) || []).length;
        return acc.concat({ pageNum, count });
      }
      return acc;
    }, []);

    this.setState({ results: res });
  }

  render() {
    const { searchWord } = this.state;
    const { jumpToPage, selectedPage } = this.props;

    const LIST_ITEM_HEIGHT = 50;
    return (
      <div>
        <div className="pa2">
          <input
            type="text"
            className="w-100 h-100 f7 pa3 border--red"
            value={searchWord}
            placeholder="Wpisz wyszukiwaną frazę..."
            onChange={ev => this.setSearch(ev.target.value)}
            onKeyPress={event => {
              if (event.key === "Enter") {
                this.handleSearch();
              }
            }}
          />
        </div>
        <ul className="search-panel__results overflow-scroll">
          {this.state.results.map((result, idx) => {
            const pageNum = parseInt(result.pageNum);
            return (
              <li
                className={`f7 pl2 bb b--near-white flex flex-column justify-center align-center pointer dim ${
                  pageNum === selectedPage ? "red b" : "black"
                }`}
                style={{ height: LIST_ITEM_HEIGHT }}
                onClick={() => jumpToPage(pageNum)}
                key={idx}
              >
                <div className="color-washed-red">Strona: {pageNum}</div>
                <div>Liczba wystąpień: {result.count}</div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }
}

class PDFViewer extends React.Component {
  constructor(props) {
    super(props);
    autoBind(this);

    this.state = {
      numPages: null,
      pagesContent: null,
      scale: 1,
      pdfContainerRect: null,
      textContentRect: null
    };

    this._mounted = false;
  }

  componentDidMount() {
    this._mounted = true;

    this.updateViewContainers();
    window.addEventListener("resize", this.updateViewContainers);
  }

  componentWillUnmount() {
    this._mounted = false;

    window.removeEventListener("resize", this.updateViewContainers);
  }

  updateViewContainers() {
    if (!this.pdfContainerRef) {
      return;
    }

    const textContent = this.pdfContainerRef.querySelector(".react-pdf__Page__textContent");

    const pdfContainerRect = this.pdfContainerRef.getBoundingClientRect();
    const textContentRect = textContent && textContent.getBoundingClientRect();

    const next = {
      pdfContainerRect: { width: pdfContainerRect.width, height: pdfContainerRect.height },
      textContentRect: textContent ? { width: textContentRect.width, height: textContentRect.height } : null
    };

    // only re-render when a size actually changed: every render re-runs the text layer, whose success
    // callback lands here again, so an unconditional setState would loop and keep the layer empty
    if (
      JSON.stringify(next) !==
      JSON.stringify({ pdfContainerRect: this.state.pdfContainerRect, textContentRect: this.state.textContentRect })
    ) {
      this.setState(next);
    }
  }

  // react-pdf rebuilds the text layer whenever customTextRenderer changes identity,
  // so keep one function per search phrase instead of a new one on every render
  textRendererFor(search) {
    if (!this._textRenderer || this._textRendererSearch !== search) {
      this._textRendererSearch = search;
      this._textRenderer = ({ str }) => highlightHtml(str, search);
    }
    return this._textRenderer;
  }

  cachePdfData(pdf) {
    if (!this._mounted) {
      return null;
    }

    const promises = Array.from({ length: pdf.numPages }, (v, i) => i + 1).map(pageNumber => pdf.getPage(pageNumber));

    Promise.all(promises).then(values => {
      const contentPromises = values.map(page => page.getTextContent());

      Promise.all(contentPromises).then(resolvedPageContentPromises => {
        const pagesContent = resolvedPageContentPromises.reduce((accPageContents, pageContent, idx) => {
          accPageContents[idx + 1] = pageContent.items.reduce(
            (accStr, strValue) => accStr.concat(strValue.str.toLowerCase() + " "),
            ""
          );
          return accPageContents;
        }, {});

        this.setState({ pagesContent });
      });
    });
  }

  onDocumentSuccess(pdf) {
    this.setState({ numPages: pdf.numPages });
    this.cachePdfData(pdf);
  }

  jumpToPage(num) {
    this.props.handlePageChange(parseInt(num));
  }

  decPage() {
    this.jumpToPage(Math.max(1, this.props.pageNumber - 1));
  }

  incPage() {
    if (!this.state.numPages) {
      return;
    }

    this.jumpToPage(Math.min(this.props.pageNumber + 1, this.state.numPages));
  }

  incScale() {
    this.setState({ scale: this.state.scale * 1.2 });
  }

  decScale() {
    this.setState({ scale: this.state.scale * 0.8 });
  }

  render() {
    const { file, searchFromUrl, handleSearchChange, pageNumber } = this.props;
    const { numPages, pdfContainerRect, textContentRect } = this.state;
    const shouldFixZoom = pdfContainerRect && textContentRect && textContentRect.width > pdfContainerRect.width;

    return (
      <div className="relative">
        <div style={{ position: "absolute", top: 0, left: 0, zIndex: 99 }}>
          <button
            className="bg-animate bg-red white inline-flex hover-bg-dark-red justify-center items-center ba b--near-white tc square-20"
            onClick={this.incScale}
          >
            <i className="material-icons">zoom_in</i>
          </button>
          <button
            className="bg-animate bg-red white inline-flex hover-bg-dark-red justify-center items-center ba b--near-white tc square-20"
            onClick={this.decScale}
          >
            <i className="material-icons">zoom_out</i>
          </button>
        </div>
        <div className="viewer-container flex">
          <div
            className={`w-80 overflow-scroll bg-near-white br b--moon-gray ${shouldFixZoom ? "pdf-zoom-fix" : ""}`}
            ref={r => (this.pdfContainerRef = r)}
          >
            <Document file={file} onLoadSuccess={this.onDocumentSuccess} loading={<WrappedSpinner />}>
              <Page
                pageNumber={pageNumber}
                loading={<WrappedSpinner />}
                renderTextLayer={true}
                scale={this.state.scale}
                onRenderSuccess={this.updateViewContainers}
                onRenderTextLayerSuccess={this.updateViewContainers}
                customTextRenderer={this.textRendererFor(searchFromUrl)}
              />
            </Document>
          </div>
          <div className="w-20">
            <SearchPanel
              pagesContent={this.state.pagesContent}
              setSearchHighlight={handleSearchChange}
              jumpToPage={this.jumpToPage}
              selectedPage={pageNumber}
              searchFromUrl={searchFromUrl}
            />
          </div>
        </div>
        <div className="bg-near-white bt b--moon-gray f7 dark-gray w-80 tc flex items-center justify-between">
          <a className="bg-near-white red pdf-btn justify-center items-center inline-flex" onClick={this.decPage}>
            <i className="material-icons">navigate_before</i>
          </a>
          <p>
            {pageNumber} / {numPages}
          </p>
          <a className="bg-near-white red pdf-btn justify-center items-center inline-flex" onClick={this.incPage}>
            <i className="material-icons">navigate_next</i>
          </a>
        </div>
      </div>
    );
  }
}

class DocumentPreview extends React.Component {
  constructor(props) {
    super(props);

    autoBind(this);

    this.state = {
      numPages: null,
      info: null,
      loading: true,
      error: null
    };
  }

  componentDidMount() {
    fetch(`/api/${this.props.regional ? "regional" : "general"}/documents/?hash=${this.props.match.params.hash}`)
      .then(res => {
        const contentType = res.headers.get("content-type") || "";

        if (!res.ok || !contentType.includes("application/json")) {
          throw new Error("Document API did not return JSON");
        }

        return res.json();
      })
      .then(info => {
        const documentInfo = info && Array.isArray(info.data) ? info.data[0] : null;
        this.setState({
          info: documentInfo,
          loading: false,
          error: documentInfo ? null : "Nie znaleziono dokumentu."
        });
      })
      .catch(() => {
        this.setState({
          loading: false,
          error: "Nie udało się pobrać informacji o dokumencie."
        });
      });
  }

  handleSearchChange(value) {
    const hash = this.props.match.params.hash;
    const search = queryString.parse(this.props.location.search);

    const newSearch = removeNullKeys(Object.assign({}, search, { search: value }));
    this.props.history.push(
      `/document/${this.props.regional ? "regional" : "general"}/${hash}?${queryString.stringify(newSearch)}`
    );
  }

  handlePageChange(pageNum) {
    const hash = this.props.match.params.hash;
    const search = queryString.parse(this.props.location.search);

    const newSearch = removeNullKeys(Object.assign({}, search, { pageNum: parseInt(pageNum) }));
    this.props.history.push(
      `/document/${this.props.regional ? "regional" : "general"}/${hash}?${queryString.stringify(newSearch)}`
    );
  }

  render() {
    const pdfUrl = buildPdfUrl(this.props.match.params.hash);
    const search = queryString.parse(this.props.location.search);
    const pageNum = search.pageNum ? parseInt(search.pageNum) : 1;
    const searchWord = search.search;

    if (this.state.loading) {
      return (
        <div className="w-100 p5 center document-preview flex justify-center items-center">
          <WrappedSpinner />
        </div>
      );
    }

    if (this.state.error) {
      return (
        <div className="w-70 p5 center">
          <h3 className="red">{this.state.error}</h3>
        </div>
      );
    }

    return (
      <div className="w-100 p5 center document-preview">
        <div className="flex">
          <div className="w-20 pa3 br b--moon-gray">
            <h3 className="title">{this.state.info.title}</h3>
            <h5 className="title">Żródło: {this.state.info.sourceName}</h5>
            <h5 className="title">Data Publikacji: {this.state.info.date && formatDate(this.state.info.date)}</h5>
            <h5 className="title">
              Data Ostatniego Pobrania: {this.state.info.date && formatDate(this.state.info.lastDownload)}
            </h5>
            <div>
              <a className="red flex items-center" href={this.state.info.url}>
                <i className="material-icons">attachment</i> Pobierz dziennik ze źródła
              </a>
            </div>
          </div>
          <div className="w-80">
            <PDFViewer
              file={pdfUrl}
              pageNumber={pageNum}
              searchFromUrl={searchWord}
              handleSearchChange={this.handleSearchChange}
              handlePageChange={this.handlePageChange}
            />
          </div>
        </div>
      </div>
    );
  }
}

module.exports = DocumentPreview;
