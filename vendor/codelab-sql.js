/* MyNextCert Code Lab: SQL (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time SQL is opened in Code Lab. Plain data only: nothing here is run as code.

   A SQL lab holds a small database (db: table name -> { c: column names, r: rows of text values }). A step lights up
   the rows a query keeps (hit; cut: they are about to be deleted), changes tables (db) and shows what the query hands
   back (res) in the Result box. -- starts a comment (cm). ' and " mean different things in SQL ('text' is a value,
   "name" is a column), so they are different answers (strict). The lessons use SQLite, the database built into every
   phone and browser; the queries also work in MySQL, PostgreSQL and SQL Server unless a reason says otherwise.
   Hidden fields only the test reads: lab.bind / turn.bind (the values handed to :name slots) and turn.db (the tables
   a Your turn starts from, when they differ from the lab's).
   tests/codelab_sql_trace.py runs every lab in real SQLite and compares each step with what really happened. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  function G(c, r) { return { c: c, r: r }; }
  function N(name, g) { return { n: name, c: g.c, r: g.r }; }
  /* a login log: one row per try. New rows get bigger ids */
  var LOG = G(["id", "user", "ip", "result"], [
    ["1", "ana", "10.0.0.5", "ok"],
    ["2", "root", "203.0.113.9", "fail"],
    ["3", "admin", "203.0.113.9", "fail"],
    ["4", "ana", "192.0.2.44", "fail"],
    ["5", "root", "203.0.113.9", "fail"],
    ["6", "kim", "10.0.0.8", "ok"]]);
  var USERS = G(["name", "role", "locked"], [["ana", "analyst", "no"], ["kim", "it", "no"], ["root", "system", "no"]]);
  var BLOCKED = G(["ip", "why"], [["203.0.113.9", "guessing"], ["192.0.2.44", "scanner"]]);
  /* (a real app stores a hash of each password, never the password itself) */
  var ACCTS = G(["name", "pw"], [["ana", "tide42"], ["kim", "lime7"], ["admin", "rock9"]]);
  var WEB = G(["ip", "path"], [
    ["10.0.0.5", "/login?u=kim"],
    ["203.0.113.9", "/login?u=x'"],
    ["203.0.113.9", "/login?u='+OR+1=1"],
    ["10.0.0.8", "/home"],
    ["203.0.113.9", "/login?u=admin'--"]]);
  var ALL = [0, 1, 2, 3, 4, 5];
  /* some columns of a table, for the rows at these positions (all rows when none are given) */
  function pick(g, cols, at) {
    var k = cols.map(function (c) { return g.c.indexOf(c); });
    return G(cols, (at || g.r.map(function (x, i) { return i; })).map(function (i) { return k.map(function (j) { return g.r[i][j]; }); }));
  }
  function rowsAt(g, at) { return pick(g, g.c, at); }
  function where(g, col, fn) { var k = g.c.indexOf(col), o = []; g.r.forEach(function (x, i) { if (fn(x[k])) o.push(i); }); return o; }
  function setCell(g, at, col, v) { var k = g.c.indexOf(col); return G(g.c, g.r.map(function (x, i) { return at.indexOf(i) >= 0 ? x.map(function (y, j) { return j === k ? v : y; }) : x; })); }
  var FAIL = where(LOG, "result", function (v) { return v === "fail"; });   /* 1, 2, 3, 4 */
  var OK = [0, 5];
  var JOINED = [0, 1, 3, 4, 5];   /* the logins whose user has a row in users (admin has none) */
  var COUNT = ["COUNT(*)"];
  var NONE_ACC = G(["name"], []);

  L.sql = {
    id: "sql", name: "SQL", tag: "SQL",
    blurb: "Ask a database questions. Find, count and join records; spot SQL injection.",
    kw: "SELECT|FROM|WHERE|AND|OR|NOT|IN|ORDER|BY|ASC|DESC|LIMIT|DISTINCT|LIKE|COUNT|AS|GROUP|HAVING|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|TEXT|INTEGER|JOIN|ON|NULL|IS",
    cm: "--.*$",
    strict: true, tf: ["TRUE", "FALSE"],
    soon: [],
    units: [{
      id: "s1", name: "First queries",
      labs: [{
        id: "s1.1", title: "Read a whole table", file: "first.sql", topic: "SELECT *",
        db: { logins: LOG },
        code: ["SELECT * FROM logins;", "SELECT user FROM logins;"],
        steps: [
          { ln: 1, hit: { logins: ALL }, res: LOG, cap: "SELECT * hands back every column of every row.",
            why: "SELECT says what to show, FROM says which table. * means every column. There is no test, so every row is kept." },
          { ln: 2, hit: { logins: ALL }, res: pick(LOG, ["user"]), cap: "Name a column instead of * to get just that column.",
            why: "Still 6 rows: you asked for less of each row, not fewer rows. The ; ends a query." }
        ],
        turn: {
          task: "Show every column of every row in logins.",
          code: ["SELECT §0§ FROM logins;"],
          chips: ["*", "all", "logins", "%"],
          blanks: [{ ok: ["*"], no: {
            "all": "ALL is a SQL word with its own meaning, so it can't stand for the columns. The database stops: syntax error.",
            "logins": "logins is the table, not a column. The database stops: no such column: logins.",
            "%": "% is a math sign (the remainder after dividing). The database stops: syntax error."
          } }],
          res: LOG, done: "SELECT * handed back all 6 rows and all 4 columns.",
          hints: ["One sign means every column.", "It is the star.", "SELECT * FROM logins;"]
        }
      }, {
        id: "s1.2", title: "Pick the columns", file: "columns.sql", topic: "SELECT columns",
        db: { logins: LOG },
        code: ["SELECT user, ip FROM logins;", "SELECT ip, user FROM logins;"],
        steps: [
          { ln: 1, hit: { logins: ALL }, res: pick(LOG, ["user", "ip"]), cap: "List the columns you want, with a comma between them.",
            why: "The result keeps the order you wrote: user first, then ip. The table itself doesn't change." },
          { ln: 2, hit: { logins: ALL }, res: pick(LOG, ["ip", "user"]), cap: "Same columns, other order: the result follows your list.",
            why: "A SOC report often puts the address first. Order the columns the way the reader needs them." }
        ],
        turn: {
          task: "Show each login's ip and result, ip first.",
          code: ["SELECT §0§ FROM logins;"],
          chips: ["ip, result", "result, ip", "ip result", "ip AND result"],
          blanks: [{ ok: ["ip, result", "ip,result"], no: {
            "result, ip": "Right columns, wrong order: result comes first.",
            "ip result": "Without a comma the second word renames the first column: you get the ip values under the heading result.",
            "ip AND result": "AND joins two tests. This makes one column of 0s, not two columns."
          } }],
          res: pick(LOG, ["ip", "result"]), done: "Two columns, in the order you listed them.",
          hints: ["Two column names go in the blank.", "Put a comma between them, ip first.", "SELECT ip, result FROM logins;"]
        }
      }, {
        id: "s1.3", title: "Keep only some rows", file: "where.sql", topic: "WHERE",
        db: { logins: LOG },
        code: ["SELECT * FROM logins", "WHERE result = 'fail';", "SELECT * FROM logins", "WHERE user = 'ana';"],
        steps: [
          { ln: [1, 2], hit: { logins: FAIL }, res: rowsAt(LOG, FAIL), cap: "WHERE keeps only the rows where the test is true.",
            why: "The database checks result = 'fail' on each row and keeps 4. Text goes in single quotes." },
          { ln: [3, 4], hit: { logins: [0, 3] }, res: rowsAt(LOG, [0, 3]), cap: "A new test: only ana's logins.",
            why: "= compares text exactly. An analyst runs this kind of query to see one account's activity." }
        ],
        turn: {
          task: "Show only the logins that worked (result ok).",
          code: ["SELECT * FROM logins", "WHERE result = §0§;"],
          chips: ["'ok'", "ok", "'OK'", "'fail'"],
          blanks: [{ ok: ["'ok'"], no: {
            "ok": "Without quotes, ok is read as a column name. The database stops: no such column: ok.",
            "'OK'": "= compares text exactly. OK in capitals matches no row, so the result is empty.",
            "'fail'": "That keeps the 4 failed logins, not the ones that worked."
          } }],
          res: rowsAt(LOG, OK), done: "WHERE kept the 2 logins that worked.",
          hints: ["The value is text, so it needs quotes.", "Single quotes, small letters, like the table.", "WHERE result = 'ok';"]
        }
      }, {
        id: "s1.4", title: "Compare numbers", file: "numbers.sql", topic: "> < >= <=",
        db: { logins: LOG },
        code: ["SELECT id, user FROM logins", "WHERE id > 3;", "SELECT id, user FROM logins", "WHERE id <= 2;"],
        steps: [
          { ln: [1, 2], hit: { logins: [3, 4, 5] }, res: pick(LOG, ["id", "user"], [3, 4, 5]), cap: "> keeps the rows whose id is bigger than 3.",
            why: "Numbers need no quotes. New rows get bigger ids, so id > 3 means the newest logins." },
          { ln: [3, 4], hit: { logins: [0, 1] }, res: pick(LOG, ["id", "user"], [0, 1]), cap: "<= means less than or equal to.",
            why: "The others: < less than, >= at least, = equal, != or <> not equal." }
        ],
        turn: {
          task: "Show the logins with id 5 and up.",
          code: ["SELECT * FROM logins", "WHERE id §0§ 5;"],
          chips: [">=", ">", "=>", "=="],
          blanks: [{ ok: [">="], no: {
            ">": "> leaves out 5 itself. You get only login 6.",
            "=>": "The sign is written >=, with > first. The database stops: syntax error.",
            "==": "== means equal, so you get only login 5."
          } }],
          res: rowsAt(LOG, [4, 5]), done: ">= kept 5 and everything bigger.",
          hints: ["5 itself must be kept.", "You want at least 5: bigger or equal.", "WHERE id >= 5;"]
        }
      }, {
        id: "s1.5", title: "Combine tests", file: "andor.sql", topic: "AND, OR",
        db: { logins: LOG },
        code: ["SELECT * FROM logins", "WHERE result = 'fail'", "AND user = 'root';", "SELECT * FROM logins", "WHERE user = 'kim'", "OR user = 'ana';"],
        steps: [
          { ln: [1, 2, 3], hit: { logins: [1, 4] }, res: rowsAt(LOG, [1, 4]), cap: "AND: a row is kept only if both tests are true.",
            why: "Failed AND root: 2 rows. Each test you add with AND makes the result smaller." },
          { ln: [4, 5, 6], hit: { logins: [0, 3, 5] }, res: rowsAt(LOG, [0, 3, 5]), cap: "OR: a row is kept if either test is true.",
            why: "kim OR ana: 3 rows. Each test you add with OR makes the result bigger." }
        ],
        turn: {
          task: "Show the failed logins by admin.",
          code: ["SELECT * FROM logins", "WHERE result = 'fail'", "§0§ user = 'admin';"],
          chips: ["AND", "OR", "&", "ALSO"],
          blanks: [{ ok: ["AND", "and"], no: {
            "OR": "OR keeps rows where either test is true: every failed login, not just admin's.",
            "&": "& is a sign for bit math, not a way to join tests. No row passes, so the result is empty.",
            "ALSO": "ALSO isn't a SQL word. The database stops: syntax error."
          } }],
          res: rowsAt(LOG, [2]), done: "Both tests had to be true: one row.",
          hints: ["Both tests must be true.", "The word is the same as in English.", "AND user = 'admin';"]
        }
      }]
    }, {
      id: "s2", name: "Sort and shape",
      labs: [{
        id: "s2.1", title: "Sort the rows", file: "sort.sql", topic: "ORDER BY",
        db: { logins: LOG },
        code: ["SELECT user FROM logins", "ORDER BY user;", "SELECT user, ip FROM logins", "ORDER BY user, ip;"],
        steps: [
          { ln: [1, 2], hit: { logins: ALL }, res: pick(LOG, ["user"], [2, 0, 3, 5, 1, 4]), cap: "ORDER BY sorts the result: A to Z, smallest number first.",
            why: "Without ORDER BY the database may hand rows back in any order. Sort whenever order matters." },
          { ln: [3, 4], hit: { logins: ALL }, res: pick(LOG, ["user", "ip"], [2, 0, 3, 5, 1, 4]), cap: "A second column breaks ties: ana's two rows sort by ip.",
            why: "Text sorts character by character, so 10.0.0.5 comes before 192.0.2.44." }
        ],
        turn: {
          task: "List every ip, A to Z.",
          code: ["SELECT ip FROM logins", "§0§ ip;"],
          chips: ["ORDER BY", "SORT BY", "GROUP BY", "ORDER"],
          blanks: [{ ok: ["ORDER BY", "order by"], no: {
            "SORT BY": "SQL says ORDER BY, not SORT BY. The database stops: syntax error.",
            "GROUP BY": "GROUP BY folds rows with the same ip into one: you get 4 rows, not 6.",
            "ORDER": "ORDER needs BY after it. The database stops: syntax error."
          } }],
          res: pick(LOG, ["ip"], [0, 5, 3, 1, 2, 4]), done: "All 6 addresses, sorted.",
          hints: ["Two words, the same as in the steps.", "The first word means the order of things.", "ORDER BY ip;"]
        }
      }, {
        id: "s2.2", title: "Newest first", file: "desc.sql", topic: "DESC",
        db: { logins: LOG },
        code: ["SELECT id, ip FROM logins", "ORDER BY id DESC;", "SELECT user FROM logins", "ORDER BY user DESC;"],
        steps: [
          { ln: [1, 2], hit: { logins: ALL }, res: pick(LOG, ["id", "ip"], [5, 4, 3, 2, 1, 0]), cap: "DESC turns the sort around: biggest first.",
            why: "With ids, biggest means newest. Newest first is how most log screens show events." },
          { ln: [3, 4], hit: { logins: ALL }, res: pick(LOG, ["user"], [1, 4, 5, 0, 3, 2]), cap: "DESC on text: Z to A.",
            why: "ASC (A to Z, smallest first) is what you get when you write neither." }
        ],
        turn: {
          task: "Show every login, smallest id first.",
          code: ["SELECT * FROM logins", "ORDER BY id §0§;"],
          chips: ["ASC", "DESC", "UP", "FIRST"],
          blanks: [{ ok: ["ASC", "asc"], no: {
            "DESC": "DESC puts the biggest id first.",
            "UP": "UP isn't a SQL word. The database stops: syntax error.",
            "FIRST": "FIRST alone isn't a sort order. The database stops: syntax error."
          } }],
          res: LOG, done: "ASC sorted the ids smallest first.",
          hints: ["It is the opposite of DESC.", "Three letters, short for ascending.", "ORDER BY id ASC;"]
        }
      }, {
        id: "s2.3", title: "Just the first few", file: "limit.sql", topic: "LIMIT",
        db: { logins: LOG },
        code: ["SELECT id, user FROM logins", "ORDER BY id DESC", "LIMIT 2;", "SELECT ip FROM logins", "LIMIT 1;"],
        steps: [
          { ln: [1, 2, 3], hit: { logins: ALL }, res: pick(LOG, ["id", "user"], [5, 4]), cap: "LIMIT 2 keeps the first 2 rows of the sorted result.",
            why: "Sort newest first, then LIMIT: the 2 newest logins. All 6 rows are read; LIMIT cuts what comes back." },
          { ln: [4, 5], hit: { logins: ALL }, res: pick(LOG, ["ip"], [0]), cap: "LIMIT without ORDER BY: whatever row comes first.",
            why: "Good for a quick look at what a table holds. To get the newest, sort first." }
        ],
        turn: {
          task: "Show the 3 newest logins.",
          code: ["SELECT * FROM logins", "ORDER BY id DESC", "§0§ 3;"],
          chips: ["LIMIT", "TOP", "MAX", "FIRST"],
          blanks: [{ ok: ["LIMIT", "limit"], no: {
            "TOP": "TOP is how SQL Server does it, and it goes right after SELECT. Here the database stops: syntax error.",
            "MAX": "MAX is a function that finds the biggest value. The database stops: syntax error.",
            "FIRST": "FIRST isn't how this database cuts a result. It stops: syntax error."
          } }],
          res: rowsAt(LOG, [5, 4, 3]), done: "Sorted newest first, then cut to 3 rows.",
          hints: ["The word goes after ORDER BY.", "It sets a limit on the rows.", "LIMIT 3;"]
        }
      }, {
        id: "s2.4", title: "No repeats", file: "distinct.sql", topic: "DISTINCT",
        db: { logins: LOG },
        code: ["SELECT ip FROM logins;", "SELECT DISTINCT ip", "FROM logins ORDER BY ip;"],
        steps: [
          { ln: 1, hit: { logins: ALL }, res: pick(LOG, ["ip"]), cap: "6 rows, and 203.0.113.9 shows up 3 times.",
            why: "Each login is its own row, so an address that logs in often repeats." },
          { ln: [2, 3], hit: { logins: ALL }, res: pick(LOG, ["ip"], [0, 5, 3, 1]), cap: "DISTINCT drops repeated rows: each ip once.",
            why: "4 different addresses. A quick way to list every source that touched a system." }
        ],
        turn: {
          task: "List each user name once, A to Z.",
          code: ["SELECT §0§ user", "FROM logins ORDER BY user;"],
          chips: ["DISTINCT", "UNIQUE", "ALL", "ONCE"],
          blanks: [{ ok: ["DISTINCT", "distinct"], no: {
            "UNIQUE": "UNIQUE is used when making a table, not in SELECT. The database stops: syntax error.",
            "ALL": "ALL is what you get anyway: repeats kept. ana and root show twice.",
            "ONCE": "ONCE isn't a SQL word, so it is read as a column name. The database stops: no such column: ONCE."
          } }],
          res: pick(LOG, ["user"], [2, 0, 5, 1]), done: "4 names, each once.",
          hints: ["One word goes right after SELECT.", "It means different from each other.", "SELECT DISTINCT user"]
        }
      }, {
        id: "s2.5", title: "Match a pattern", file: "like.sql", topic: "LIKE, %",
        db: { logins: LOG },
        code: ["SELECT id, ip FROM logins", "WHERE ip LIKE '10.%';", "SELECT id, user FROM logins", "WHERE user LIKE '%a%';"],
        steps: [
          { ln: [1, 2], hit: { logins: [0, 5] }, res: pick(LOG, ["id", "ip"], [0, 5]), cap: "LIKE matches a pattern. % stands for any text, even none.",
            why: "'10.%' means starts with 10. (the inside network here). Good for finding every address in a range." },
          { ln: [3, 4], hit: { logins: [0, 2, 3] }, res: pick(LOG, ["id", "user"], [0, 2, 3]), cap: "'%a%' means an a anywhere in the name.",
            why: "ana, admin and ana match. In SQLite, LIKE ignores capitals: '%A%' finds the same rows." }
        ],
        turn: {
          task: "Show the logins from addresses that start with 203.",
          code: ["SELECT * FROM logins", "WHERE ip LIKE §0§;"],
          chips: ["'203%'", "'203'", "'%203'", "'203*'"],
          blanks: [{ ok: ["'203%'", "'203.%'"], no: {
            "'203'": "Without % the whole ip must be exactly 203. No row matches.",
            "'%203'": "%203 means ends with 203. No ip here ends that way.",
            "'203*'": "* isn't a wildcard in LIKE; % is. No ip has a star in it."
          } }],
          res: rowsAt(LOG, [1, 2, 4]), done: "3 logins came from 203.0.113.9.",
          hints: ["The pattern is text, so it goes in quotes.", "Write how it starts, then the sign for any text.", "WHERE ip LIKE '203%';"]
        }
      }]
    }, {
      id: "s3", name: "Count and group",
      labs: [{
        id: "s3.1", title: "Count rows", file: "count.sql", topic: "COUNT(*)",
        db: { logins: LOG },
        code: ["SELECT COUNT(*) FROM logins;", "SELECT COUNT(*) FROM logins", "WHERE result = 'fail';"],
        steps: [
          { ln: 1, hit: { logins: ALL }, res: G(COUNT, [["6"]]), cap: "COUNT(*) hands back one number: how many rows.",
            why: "The result is a table too: one column, one row. The column is named after what you wrote." },
          { ln: [2, 3], hit: { logins: FAIL }, res: G(COUNT, [["4"]]), cap: "With WHERE, it counts only the rows the test keeps.",
            why: "4 failed logins. Counts like this drive SOC alerts: too many failures in a short time." }
        ],
        turn: {
          task: "Count the logins that worked.",
          code: ["SELECT §0§ FROM logins", "WHERE result = 'ok';"],
          chips: ["COUNT(*)", "COUNT", "*", "SUM(*)"],
          blanks: [{ ok: ["COUNT(*)"], no: {
            "COUNT": "Without (*) COUNT is read as a column name. The database stops: no such column: COUNT.",
            "*": "* hands back the 2 rows themselves, not how many there are.",
            "SUM(*)": "SUM adds up the numbers in one column; it can't take *. The database stops: wrong number of arguments."
          } }],
          res: G(COUNT, [["2"]]), done: "COUNT(*) counted the 2 rows the test kept.",
          hints: ["You want a number, not the rows.", "The function from the steps, with what goes inside it.", "SELECT COUNT(*) FROM logins"]
        }
      }, {
        id: "s3.2", title: "Name the result", file: "as.sql", topic: "AS",
        db: { logins: LOG },
        code: ["SELECT COUNT(*) AS fails", "FROM logins", "WHERE result = 'fail';", "SELECT user AS who, ip", "FROM logins WHERE id = 3;"],
        steps: [
          { ln: [1, 2, 3], hit: { logins: FAIL }, res: G(["fails"], [["4"]]), cap: "AS gives a column a name of your own.",
            why: "fails reads better than COUNT(*) in a report, and the new name can be used later, in ORDER BY." },
          { ln: [4, 5], hit: { logins: [2] }, res: G(["who", "ip"], [["admin", "203.0.113.9"]]), cap: "AS works on any column, not just counts.",
            why: "Only the heading of the result changes. The table still calls the column user." }
        ],
        turn: {
          task: "Count every login and name the column total.",
          code: ["SELECT COUNT(*) §0§ total", "FROM logins;"],
          chips: ["AS", "=", "IS", ","],
          blanks: [{ ok: ["AS", "as"], no: {
            "=": "= compares. The database looks for a column named total: no such column: total.",
            "IS": "IS compares too. The database looks for a column named total: no such column: total.",
            ",": "A comma starts a second column. The database looks for one named total: no such column: total."
          } }],
          res: G(["total"], [["6"]]), done: "The count came back under the name total.",
          hints: ["One short word goes between the count and its new name.", "Two letters, as in known as.", "SELECT COUNT(*) AS total"]
        }
      }, {
        id: "s3.3", title: "Count per group", file: "group.sql", topic: "GROUP BY",
        db: { logins: LOG },
        code: ["SELECT user, COUNT(*)", "FROM logins", "GROUP BY user;", "SELECT result, COUNT(*)", "FROM logins GROUP BY result;"],
        steps: [
          { ln: [1, 2, 3], hit: { logins: ALL }, res: G(["user", "COUNT(*)"], [["admin", "1"], ["ana", "2"], ["kim", "1"], ["root", "2"]]),
            cap: "GROUP BY makes one row per user, and COUNT counts each group.",
            why: "6 rows go in, 4 come out: one per user. Each count says how many rows were folded into it." },
          { ln: [4, 5], hit: { logins: ALL }, res: G(["result", "COUNT(*)"], [["fail", "4"], ["ok", "2"]]), cap: "Group by result: how many failed, how many worked.",
            why: "One query answers what took two before. The groups come back sorted here, but only ORDER BY promises an order." }
        ],
        turn: {
          task: "Count the logins from each ip.",
          code: ["SELECT ip, COUNT(*)", "FROM logins", "§0§ ip;"],
          chips: ["GROUP BY", "ORDER BY", "DISTINCT", "SORT BY"],
          blanks: [{ ok: ["GROUP BY", "group by"], no: {
            "ORDER BY": "Without GROUP BY, COUNT(*) folds all 6 rows into one: a single row that says 6.",
            "DISTINCT": "DISTINCT goes right after SELECT, not at the end. The database stops: syntax error.",
            "SORT BY": "SQL has no SORT BY. The database stops: syntax error."
          } }],
          res: G(["ip", "COUNT(*)"], [["10.0.0.5", "1"], ["10.0.0.8", "1"], ["192.0.2.44", "1"], ["203.0.113.9", "3"]]), done: "One row per address, each with its count.",
          hints: ["You want one row per ip.", "The two words that fold rows into groups.", "GROUP BY ip;"]
        }
      }, {
        id: "s3.4", title: "Biggest groups first", file: "top.sql", topic: "GROUP BY + ORDER BY",
        db: { logins: LOG },
        code: ["SELECT ip, COUNT(*) AS n", "FROM logins", "GROUP BY ip", "ORDER BY n DESC, ip;", "SELECT ip, COUNT(*) AS n", "FROM logins", "WHERE result = 'fail'", "GROUP BY ip;"],
        steps: [
          { ln: [1, 2, 3, 4], hit: { logins: ALL }, res: G(["ip", "n"], [["203.0.113.9", "3"], ["10.0.0.5", "1"], ["10.0.0.8", "1"], ["192.0.2.44", "1"]]),
            cap: "Sort by the count, biggest first: the busiest ip on top.",
            why: "n is the name AS gave the count. ip breaks the ties between the addresses with 1 login each." },
          { ln: [5, 6, 7, 8], hit: { logins: FAIL }, res: G(["ip", "n"], [["192.0.2.44", "1"], ["203.0.113.9", "3"]]), cap: "WHERE first, then GROUP BY: failed logins per ip.",
            why: "WHERE drops rows before they are grouped. 203.0.113.9 failed 3 times: worth a closer look." }
        ],
        turn: {
          task: "Put the ip with the most logins on top.",
          code: ["SELECT ip, COUNT(*) AS n", "FROM logins GROUP BY ip", "ORDER BY §0§, ip;"],
          chips: ["n DESC", "n", "DESC n", "COUNT"],
          blanks: [{ ok: ["n DESC", "n desc", "COUNT(*) DESC"], no: {
            "n": "Without DESC the sort goes smallest first, so 203.0.113.9 ends up at the bottom.",
            "DESC n": "DESC goes after the column it sorts. The database stops: syntax error.",
            "COUNT": "COUNT alone is read as a column name. The database stops: no such column: COUNT."
          } }],
          res: G(["ip", "n"], [["203.0.113.9", "3"], ["10.0.0.5", "1"], ["10.0.0.8", "1"], ["192.0.2.44", "1"]]), done: "Biggest count first: 203.0.113.9 is on top.",
          hints: ["Sort by the count's name.", "Add the word for biggest first, after the name.", "ORDER BY n DESC, ip;"]
        }
      }, {
        id: "s3.5", title: "Spot a brute-force attack", file: "having.sql", topic: "HAVING",
        db: { logins: LOG },
        code: ["SELECT ip, COUNT(*) AS n", "FROM logins", "WHERE result = 'fail'", "GROUP BY ip", "HAVING n >= 3;"],
        steps: [
          { ln: [1, 2, 3, 4], hit: { logins: FAIL }, cap: "WHERE keeps the 4 failed logins; GROUP BY makes one row per ip.",
            why: "So far that is 192.0.2.44 with 1 and 203.0.113.9 with 3. HAVING comes next." },
          { ln: 5, res: G(["ip", "n"], [["203.0.113.9", "3"]]), cap: "HAVING keeps only the groups with 3 or more.",
            why: "WHERE tests rows before grouping; HAVING tests groups after. Many failures from one ip is how a brute-force attack looks." }
        ],
        turn: {
          task: "Show the users with 2 or more failed logins.",
          code: ["SELECT user, COUNT(*) AS n", "FROM logins", "WHERE result = 'fail'", "GROUP BY user", "§0§ n >= 2;"],
          chips: ["HAVING", "WHERE", "AND", "IF"],
          blanks: [{ ok: ["HAVING", "having"], no: {
            "WHERE": "A query has one WHERE, and it comes before GROUP BY. The database stops: syntax error.",
            "AND": "AND would join the count to GROUP BY user, and a count can't go there. The database stops: misuse of aggregate.",
            "IF": "IF isn't how SQL tests a group. The database stops: syntax error."
          } }],
          res: G(["user", "n"], [["root", "2"]]), done: "Only root failed twice or more.",
          hints: ["The test is on a group's count, after GROUP BY.", "Not WHERE: the word from the steps that tests groups.", "HAVING n >= 2;"]
        }
      }]
    }, {
      id: "s4", name: "Change the data",
      labs: [{
        id: "s4.1", title: "Add a row", file: "insert.sql", topic: "INSERT",
        db: { users: USERS },
        code: ["INSERT INTO users", "VALUES ('sam', 'it', 'no');", "SELECT name FROM users;"],
        steps: [
          { ln: [1, 2], db: { users: G(USERS.c, USERS.r.concat([["sam", "it", "no"]])) }, cap: "INSERT INTO adds a new row at the end of users.",
            why: "VALUES lists one value per column, in the table's own column order: name, role, locked." },
          { ln: 3, hit: { users: [0, 1, 2, 3] }, res: G(["name"], [["ana"], ["kim"], ["root"], ["sam"]]), cap: "The new row is there for every query after it.",
            why: "sam is an account now. A SOC watches for new accounts nobody asked for: attackers add them to keep a way in." }
        ],
        turn: {
          task: "Add kai: role analyst, not locked.",
          code: ["INSERT INTO users", "VALUES (§0§, 'analyst', 'no');"],
          chips: ["'kai'", "kai", "'kai',"],
          blanks: [{ ok: ["'kai'"], no: {
            "kai": "Without quotes kai is read as a column name. The database stops: no such column: kai.",
            "'kai',": "That leaves an empty spot between two commas. The database stops: syntax error."
          } }],
          res: N("users", G(USERS.c, USERS.r.concat([["kai", "analyst", "no"]]))), done: "kai is the new last row of users.",
          hints: ["The name is text.", "Text goes in single quotes, and the commas are already there.", "VALUES ('kai', 'analyst', 'no');"]
        }
      }, {
        id: "s4.2", title: "Change a value", file: "update.sql", topic: "UPDATE",
        db: { users: USERS },
        code: ["UPDATE users", "SET locked = 'yes'", "WHERE name = 'root';", "SELECT * FROM users", "WHERE locked = 'yes';"],
        steps: [
          { ln: [1, 2, 3], hit: { users: [2] }, db: { users: setCell(USERS, [2], "locked", "yes") }, cap: "UPDATE changes rows already in the table. WHERE picks which.",
            why: "SET says what changes: locked becomes yes. Only root passes the test, so only its row changes." },
          { ln: [4, 5], hit: { users: [2] }, res: G(USERS.c, [["root", "system", "yes"]]), cap: "Ask again: root is the only locked account.",
            why: "Locking an account under attack is a normal first step while a SOC looks into it." }
        ],
        turn: {
          task: "Lock kim's account.",
          code: ["UPDATE users", "SET locked = 'yes'", "WHERE name = §0§;"],
          chips: ["'kim'", "kim", "'Kim'"],
          blanks: [{ ok: ["'kim'"], no: {
            "kim": "Without quotes kim is read as a column name. The database stops: no such column: kim.",
            "'Kim'": "Capital K: no name matches, so no row changes."
          } }],
          res: N("users", setCell(USERS, [1], "locked", "yes")), done: "Only kim's row changed.",
          hints: ["The WHERE picks kim's row by name.", "Names are text: single quotes, small letters.", "WHERE name = 'kim';"]
        }
      }, {
        id: "s4.3", title: "Remove rows", file: "delete.sql", topic: "DELETE",
        db: { logins: LOG },
        code: ["DELETE FROM logins", "WHERE result = 'ok';", "SELECT COUNT(*) FROM logins;"],
        steps: [
          { ln: [1, 2], hit: { logins: OK }, cut: true, cap: "DELETE FROM removes every row the WHERE keeps: these 2.",
            why: "Look before you delete. These 2 rows are about to go, and there is no undo." },
          { ln: [1, 2], db: { logins: rowsAt(LOG, FAIL) }, cap: "Gone. The table holds only the failed logins now.",
            why: "Deleting logs can hide an attack. Many SOCs keep log tables read-only, so nobody can do this." },
          { ln: 3, hit: { logins: [0, 1, 2, 3] }, res: G(COUNT, [["4"]]), cap: "4 rows left.",
            why: "COUNT(*) is a quick way to check that a change did what you meant." }
        ],
        turn: {
          task: "Delete kim's logins, and only those.",
          code: ["DELETE FROM logins", "§0§ user = 'kim';"],
          chips: ["WHERE", "AND", "IF", "FOR"],
          blanks: [{ ok: ["WHERE", "where"], no: {
            "AND": "AND joins two tests, but there is no first test here. The database stops: syntax error.",
            "IF": "IF isn't how SQL picks rows. The database stops: syntax error.",
            "FOR": "FOR isn't how SQL picks rows. The database stops: syntax error."
          } }],
          res: N("logins", rowsAt(LOG, [0, 1, 2, 3, 4])), done: "Only kim's login is gone.",
          hints: ["The word that starts a test.", "The same word as in SELECT queries.", "WHERE user = 'kim';"]
        }
      }, {
        id: "s4.4", title: "Always add a WHERE", file: "careful.sql", topic: "UPDATE without WHERE",
        db: { users: USERS },
        code: ["UPDATE users", "SET locked = 'yes';", "UPDATE users", "SET locked = 'no'", "WHERE role = 'it';"],
        steps: [
          { ln: [1, 2], hit: { users: [0, 1, 2] }, db: { users: setCell(USERS, [0, 1, 2], "locked", "yes") }, cap: "No WHERE: every row changes. Every account is locked now.",
            why: "UPDATE and DELETE with no WHERE touch the whole table. Write the WHERE first." },
          { ln: [3, 4, 5], hit: { users: [1] }, db: { users: setCell(USERS, [0, 2], "locked", "yes") }, cap: "With a WHERE, only kim (role it) is unlocked again.",
            why: "Before a big UPDATE, run a SELECT with the same WHERE to see which rows it will change." }
        ],
        turn: {
          task: "Every account is locked. Unlock ana, and only ana.",
          code: ["UPDATE users SET locked = 'no'", "§0§;"],
          chips: ["WHERE name = 'ana'", "WHERE 'ana'", "name = 'ana'", "IF name = 'ana'"],
          blanks: [{ ok: ["WHERE name = 'ana'"], no: {
            "WHERE 'ana'": "A WHERE needs a test. 'ana' alone counts as false, so no row changes.",
            "name = 'ana'": "Without WHERE the database doesn't know a test starts. It stops: syntax error.",
            "IF name = 'ana'": "IF isn't how SQL picks rows. The database stops: syntax error."
          } }],
          db: { users: setCell(USERS, [0, 1, 2], "locked", "yes") },
          res: N("users", setCell(USERS, [1, 2], "locked", "yes")), done: "Only ana's row was unlocked.",
          hints: ["Add the part that picks the rows.", "It starts with WHERE and tests the name.", "WHERE name = 'ana';"]
        }
      }, {
        id: "s4.5", title: "Make a new table", file: "create.sql", topic: "CREATE TABLE",
        db: {},
        code: ["CREATE TABLE blocked (", "  ip TEXT,", "  why TEXT", ");", "INSERT INTO blocked VALUES", "  ('203.0.113.9', 'guessing');"],
        steps: [
          { ln: [1, 2, 3, 4], db: { blocked: G(["ip", "why"], []) }, cap: "CREATE TABLE makes a new, empty table with these columns.",
            why: "Each column gets a name and a type. TEXT holds words; INTEGER holds whole numbers." },
          { ln: [5, 6], db: { blocked: G(["ip", "why"], [["203.0.113.9", "guessing"]]) }, cap: "INSERT puts the first ip on the block list.",
            why: "Other queries can check a table like this. The next unit uses two tables in one query." }
        ],
        turn: {
          task: "Make a table named hosts with one TEXT column, name.",
          code: ["§0§ hosts (", "  name TEXT", ");"],
          chips: ["CREATE TABLE", "NEW TABLE", "MAKE TABLE", "INSERT INTO"],
          blanks: [{ ok: ["CREATE TABLE", "create table"], no: {
            "NEW TABLE": "SQL has no NEW. The database stops: syntax error.",
            "MAKE TABLE": "SQL has no MAKE. The database stops: syntax error.",
            "INSERT INTO": "INSERT INTO adds rows to a table that already exists. The database stops: syntax error."
          } }],
          res: N("hosts", G(["name"], [])), done: "hosts is a new, empty table.",
          hints: ["Two words, the same as in the steps.", "The verb is CREATE.", "CREATE TABLE hosts ("]
        }
      }]
    }, {
      id: "s5", name: "Two tables",
      labs: [{
        id: "s5.1", title: "Join two tables", file: "join.sql", topic: "JOIN ... ON",
        db: { logins: LOG, users: USERS },
        code: ["SELECT user, ip, role", "FROM logins", "JOIN users", "ON logins.user = users.name", "ORDER BY id;", "SELECT COUNT(*) FROM logins", "JOIN users ON user = name;"],
        steps: [
          { ln: [1, 2, 3, 4, 5], hit: { logins: JOINED, users: [0, 1, 2] },
            res: G(["user", "ip", "role"], [["ana", "10.0.0.5", "analyst"], ["root", "203.0.113.9", "system"], ["ana", "192.0.2.44", "analyst"], ["root", "203.0.113.9", "system"], ["kim", "10.0.0.8", "it"]]),
            cap: "JOIN puts each login next to the users row with the same name.",
            why: "ON says how rows match: logins.user = users.name. admin has no users row, so its login is left out." },
          { ln: [6, 7], hit: { logins: JOINED, users: [0, 1, 2] }, res: G(COUNT, [["5"]]), cap: "5 of the 6 logins found a match.",
            why: "When a column name is in only one of the tables, you can leave off the table name: user = name." }
        ],
        turn: {
          task: "Join each login to its users row.",
          code: ["SELECT user, role", "FROM logins JOIN users", "ON logins.user = §0§", "ORDER BY id;"],
          chips: ["users.name", "users.user", "logins.name", "users.role"],
          blanks: [{ ok: ["users.name", "name"], no: {
            "users.user": "users has no user column; its names are in name. The database stops: no such column: users.user.",
            "logins.name": "logins has no name column. The database stops: no such column: logins.name.",
            "users.role": "No user is called analyst, it or system, so nothing matches and the result is empty."
          } }],
          res: G(["user", "role"], [["ana", "analyst"], ["root", "system"], ["ana", "analyst"], ["root", "system"], ["kim", "it"]]), done: "Each login got its role from users.",
          hints: ["Match the login's user to a column in users.", "In users, the names are in the column called name.", "ON logins.user = users.name"]
        }
      }, {
        id: "s5.2", title: "Join, then filter", file: "joinwhere.sql", topic: "JOIN + WHERE",
        db: { logins: LOG, users: USERS },
        code: ["SELECT user, ip", "FROM logins JOIN users", "ON user = name", "WHERE role = 'system'", "AND result = 'fail';"],
        steps: [
          { ln: [1, 2, 3], hit: { logins: JOINED, users: [0, 1, 2] }, cap: "First the join: every login that has a users row, with its role.",
            why: "The joined rows hold the columns of both tables, so the WHERE can test role and result together." },
          { ln: [4, 5], hit: { logins: [1, 4], users: [2] }, res: G(["user", "ip"], [["root", "203.0.113.9"], ["root", "203.0.113.9"]]),
            cap: "Then WHERE keeps the failed logins on system accounts.",
            why: "role is in users, result is in logins. Failed logins on system accounts are worth an alert." }
        ],
        turn: {
          task: "Show the ips of failed logins by analysts.",
          code: ["SELECT ip FROM logins", "JOIN users ON user = name", "WHERE role = §0§", "AND result = 'fail';"],
          chips: ["'analyst'", "'ana'", "analyst", "'Analyst'"],
          blanks: [{ ok: ["'analyst'"], no: {
            "'ana'": "ana is a user name, not a role. No row matches.",
            "analyst": "Without quotes analyst is read as a column name. The database stops: no such column: analyst.",
            "'Analyst'": "Capital A: no role matches, so the result is empty."
          } }],
          res: G(["ip"], [["192.0.2.44"]]), done: "One failed login by an analyst, from 192.0.2.44.",
          hints: ["The test is on the role column from users.", "Text in single quotes, as the role is written in users.", "WHERE role = 'analyst'"]
        }
      }, {
        id: "s5.3", title: "Check against a list", file: "in.sql", topic: "IN",
        db: { logins: LOG, blocked: BLOCKED },
        code: ["SELECT id, user FROM logins", "WHERE user IN ('root', 'admin');", "SELECT id, ip FROM logins", "WHERE ip IN (", "  SELECT ip FROM blocked", ");"],
        steps: [
          { ln: [1, 2], hit: { logins: [1, 2, 4] }, res: pick(LOG, ["id", "user"], [1, 2, 4]), cap: "IN keeps a row if its value is anywhere in the list.",
            why: "Shorter than user = 'root' OR user = 'admin', and easy to make longer." },
          { ln: [3, 4, 5, 6], hit: { logins: [1, 2, 3, 4] }, res: pick(LOG, ["id", "ip"], [1, 2, 3, 4]), cap: "The list can come from another query: every blocked ip.",
            why: "The inner SELECT hands back the block list. Logins from those addresses are the ones to look at." }
        ],
        turn: {
          task: "Show the logins by kim or ana.",
          code: ["SELECT * FROM logins", "WHERE user §0§ ('kim', 'ana');"],
          chips: ["IN", "=", "LIKE", "OF"],
          blanks: [{ ok: ["IN", "in"], no: {
            "=": "= compares with one value, not a list. The database stops: row value misused.",
            "LIKE": "LIKE takes one pattern, not a list. The database stops: row value misused.",
            "OF": "OF isn't how SQL checks a list. The database stops: syntax error."
          } }],
          res: rowsAt(LOG, [0, 3, 5]), done: "IN kept every login by a name on the list.",
          hints: ["The word that checks a list.", "Two letters: is the user in the list?", "WHERE user IN ('kim', 'ana');"]
        }
      }, {
        id: "s5.4", title: "Find logins with no account", file: "notin.sql", topic: "NOT IN",
        db: { logins: LOG, users: USERS },
        code: ["SELECT id, user, ip", "FROM logins", "WHERE user NOT IN (", "  SELECT name FROM users", ");", "SELECT name FROM users", "WHERE name NOT IN (", "  SELECT user FROM logins", ");"],
        steps: [
          { ln: [1, 2, 3, 4, 5], hit: { logins: [2] }, res: pick(LOG, ["id", "user", "ip"], [2]), cap: "NOT IN keeps the rows whose value is not in the list.",
            why: "admin isn't an account here, yet someone tried it. Attackers guess common names like admin and test." },
          { ln: [6, 7, 8, 9], hit: { users: [] }, res: G(["name"], []), cap: "Turned around: accounts that never logged in. None here.",
            why: "An empty result is an answer too: every account has at least one login." }
        ],
        turn: {
          task: "Show the logins whose user is a real account (in users).",
          code: ["SELECT id, user FROM logins", "WHERE user §0§ (", "  SELECT name FROM users", ");"],
          chips: ["IN", "NOT IN", "=", "IS"],
          blanks: [{ ok: ["IN", "in"], no: {
            "NOT IN": "NOT IN keeps the opposite: only admin's login.",
            "=": "= compares with just the first name the inner query hands back (ana), so only ana's logins come back.",
            "IS": "IS compares with just one value, the first name (ana): only ana's logins come back."
          } }],
          res: pick(LOG, ["id", "user"], JOINED), done: "5 logins by real accounts. admin's is the odd one out.",
          hints: ["Is the user in the list of names?", "The opposite of NOT IN.", "WHERE user IN ("]
        }
      }, {
        id: "s5.5", title: "Count across tables", file: "report.sql", topic: "JOIN + GROUP BY",
        db: { logins: LOG, users: USERS },
        code: ["SELECT role, COUNT(*) AS n", "FROM logins", "JOIN users ON user = name", "GROUP BY role;", "SELECT role, COUNT(*) AS n", "FROM logins", "JOIN users ON user = name", "WHERE result = 'fail'", "GROUP BY role;"],
        steps: [
          { ln: [1, 2, 3, 4], hit: { logins: JOINED, users: [0, 1, 2] }, res: G(["role", "n"], [["analyst", "2"], ["it", "1"], ["system", "2"]]), cap: "Join, then group: logins per role.",
            why: "Each login takes its role from users, then GROUP BY counts each role. admin's login has no role, so it isn't counted." },
          { ln: [5, 6, 7, 8, 9], hit: { logins: [1, 3, 4], users: [0, 2] }, res: G(["role", "n"], [["analyst", "1"], ["system", "2"]]), cap: "Add WHERE to count only the failures per role.",
            why: "System accounts failed twice, analysts once. A report like this shows which kind of account is being targeted." }
        ],
        turn: {
          task: "Count the logins that worked, per role.",
          code: ["SELECT role, COUNT(*) AS n", "FROM logins", "JOIN users ON user = name", "WHERE result = 'ok'", "§0§ role;"],
          chips: ["GROUP BY", "ORDER BY", "HAVING", "BY"],
          blanks: [{ ok: ["GROUP BY", "group by"], no: {
            "ORDER BY": "Without GROUP BY the count folds every row into one: a single row that says 2.",
            "HAVING": "HAVING tests groups, but without GROUP BY there is no row per role.",
            "BY": "BY needs GROUP in front of it. The database stops: syntax error."
          } }],
          res: G(["role", "n"], [["analyst", "1"], ["it", "1"]]), done: "One login worked for an analyst, one for it.",
          hints: ["You want one row per role.", "The two words that fold rows into groups.", "GROUP BY role;"]
        }
      }]
    }, {
      id: "s6", name: "Project: SQL injection",
      labs: [{
        id: "s6.1", title: "How a login form asks", file: "login.sql", topic: "a login query",
        db: { accounts: ACCTS },
        code: ["-- form sent: kim / lime7", "SELECT name FROM accounts", "WHERE pw = 'lime7'", "AND name = 'kim';", "-- form sent: kim / guess", "SELECT name FROM accounts", "WHERE pw = 'guess'", "AND name = 'kim';"],
        steps: [
          { ln: [2, 3, 4], hit: { accounts: [1] }, res: G(["name"], [["kim"]]), cap: "The app pastes what you typed into the query, between the quotes.",
            why: "1 row back: name and password match, so the app logs you in as kim. (A real app stores a hash, never the password.)" },
          { ln: [6, 7, 8], hit: { accounts: [] }, res: NONE_ACC, cap: "Wrong password: no row matches, so no login.",
            why: "0 rows means no login. Remember that: the attack in lab 3 makes rows come back without the password." }
        ],
        turn: {
          task: "The form sent ana / tide42. Fill in the name part.",
          code: ["SELECT name FROM accounts", "WHERE pw = 'tide42'", "AND name = §0§;"],
          chips: ["'ana'", "ana", "'Ana'"],
          blanks: [{ ok: ["'ana'"], no: {
            "ana": "Without quotes ana is read as a column name. The database stops: no such column: ana.",
            "'Ana'": "Capital A: no account matches, so no login."
          } }],
          res: G(["name"], [["ana"]]), done: "One row back: ana is logged in.",
          hints: ["The app puts what was typed between quotes.", "Single quotes, small letters.", "AND name = 'ana';"]
        }
      }, {
        id: "s6.2", title: "A quote breaks the query", file: "quote.sql", topic: "' in the input",
        db: { accounts: ACCTS },
        code: ["-- form sent: kim' / guess", "SELECT name FROM accounts", "WHERE pw = 'guess'", "AND name = 'kim'';", "-- '' inside text is one '", "SELECT name FROM accounts", "WHERE pw = 'guess'", "AND name = 'kim''';"],
        steps: [
          { ln: [2, 3, 4], out: ["Error: unrecognized token: \"'kim'';\""], cap: "One extra ' and the query no longer makes sense.",
            why: "The typed ' ended the text early, so the database stops with an error. Attackers type a ' to test if a form is open to this." },
          { ln: [6, 7, 8], hit: { accounts: [] }, res: NONE_ACC, cap: "Written as '', the quote stays part of the name. No error.",
            why: "No account is called kim', so 0 rows. Doubling quotes by hand is easy to forget; lab 5 shows the real fix." }
        ],
        turn: {
          task: "Find the account named o'neil.",
          code: ["SELECT name FROM accounts", "WHERE name = §0§;"],
          chips: ["'o''neil'", "'o'neil'", "'o\\'neil'"],
          blanks: [{ ok: ["'o''neil'"], no: {
            "'o'neil'": "The second ' ends the text after o, and neil makes no sense to the database. It stops: syntax error.",
            "'o\\'neil'": "A backslash doesn't protect a quote in SQL; the text still ends after o\\. The database stops: syntax error."
          } }],
          db: { accounts: G(ACCTS.c, ACCTS.r.concat([["o'neil", "sea33"]])) },
          res: G(["name"], [["o'neil"]]), done: "'' kept the quote inside the name.",
          hints: ["The ' in the name must not end the text.", "Inside text, a quote is written twice.", "WHERE name = 'o''neil';"]
        }
      }, {
        id: "s6.3", title: "Log in without a password", file: "bypass.sql", topic: "' OR 1=1 --",
        db: { accounts: ACCTS },
        code: ["-- form sent: ' OR 1=1 --", "SELECT name FROM accounts", "WHERE pw = 'guess'", "AND name = '' OR 1=1 --'"],
        steps: [
          { ln: 4, ask: "1=1", is: true, cap: "1=1 is always true, and -- turns the rest of the line into a comment.",
            why: "The comment hides the ' the app adds at the end, so the query still runs." },
          { ln: [2, 3, 4], hit: { accounts: [0, 1, 2] }, res: pick(ACCTS, ["name"]), cap: "AND is done before OR: (pw ok AND name ok) OR 1=1. True for every row.",
            why: "Every account comes back without a password. Most apps then log you in as the first row: here, ana." }
        ],
        turn: {
          task: "Pick the name that logs in without the password.",
          code: ["SELECT name FROM accounts", "WHERE pw = 'guess'", "AND name = '§0§'"],
          chips: ["' OR 1=1 --", "OR 1=1", "' OR 1=1", "admin"],
          blanks: [{ ok: ["' OR 1=1 --"], no: {
            "OR 1=1": "Without a ' first, OR 1=1 stays inside the quotes: it is just an odd name. No row matches.",
            "' OR 1=1": "Nothing hides the ' the app adds at the end. The database stops: unrecognized token.",
            "admin": "admin is a real name, but the password test still fails: 0 rows."
          } }],
          res: pick(ACCTS, ["name"]), done: "Every account came back: the login check is broken. Only try this in labs you are allowed to test.",
          hints: ["First close the app's quote.", "Then add a test that is always true, and hide the rest.", "' OR 1=1 --"]
        }
      }, {
        id: "s6.4", title: "Spot the attack in a log", file: "hunt.sql", topic: "LIKE on web logs",
        db: { weblog: WEB },
        code: ["SELECT ip, path FROM weblog", "WHERE path LIKE '%OR+1=1%'", "OR path LIKE '%''%';", "SELECT ip, COUNT(*) AS n", "FROM weblog", "WHERE path LIKE '%''%'", "GROUP BY ip;"],
        steps: [
          { ln: [1, 2, 3], hit: { weblog: [1, 2, 4] }, res: rowsAt(WEB, [1, 2, 4]), cap: "The web server logs every page asked for. Look for SQL in the address.",
            why: "'' in the pattern means one ' character. A ' or OR+1=1 in a login address is an injection try (+ is a space)." },
          { ln: [4, 5, 6, 7], hit: { weblog: [1, 2, 4] }, res: G(["ip", "n"], [["203.0.113.9", "3"]]), cap: "All 3 tries came from one address.",
            why: "That ip is the one to block and report. Next, check the database's own logs: did any try work?" }
        ],
        turn: {
          task: "Find the requests with a -- comment in them.",
          code: ["SELECT ip, path FROM weblog", "WHERE path LIKE §0§;"],
          chips: ["'%--%'", "'--'", "%--%", "'%OR%'"],
          blanks: [{ ok: ["'%--%'"], no: {
            "'--'": "Without % the whole path must be exactly --. No row matches.",
            "%--%": "Without quotes the pattern isn't text: % is read as math and -- starts a comment. The database stops: syntax error.",
            "'%OR%'": "That finds OR, not --: you get the OR+1=1 request instead."
          } }],
          res: rowsAt(WEB, [4]), done: "One request tried to cut off the rest of the query with --.",
          hints: ["The pattern is text in quotes.", "-- can be anywhere: put % on both sides.", "WHERE path LIKE '%--%';"]
        }
      }, {
        id: "s6.5", title: "The fix: parameters", file: "safe.sql", topic: ":name slots",
        db: { accounts: ACCTS },
        bind: { pw: "guess", name: "' OR 1=1 --" },
        code: ["SELECT name FROM accounts", "WHERE pw = :pw", "AND name = :name;"],
        steps: [
          { ln: [2, 3], set: { ":pw": "guess", ":name": "' OR 1=1 --" }, cap: "The query has slots (:pw, :name). The app hands the values over separately.",
            why: "This is a parameterized query (a prepared statement). What a user types never becomes part of the SQL." },
          { ln: [1, 2, 3], hit: { accounts: [] }, res: NONE_ACC, cap: "The whole input is read as one name. No account has it: 0 rows.",
            why: "' and -- are just characters in a name now. This is the fix Security+ and PenTest+ expect: parameters, plus input checks." }
        ],
        turn: {
          task: "kim logs in with lime7. Send kim's name through its slot.",
          code: ["SELECT name FROM accounts", "WHERE pw = :pw", "AND name = §0§;"],
          chips: [":name", "':name'", ":pw"],
          blanks: [{ ok: [":name"], no: {
            "':name'": "In quotes, :name is just text: the database looks for an account literally named :name. 0 rows.",
            ":pw": "That puts the password in the name test. No account is named lime7: 0 rows."
          } }],
          bind: { pw: "lime7", name: "kim" },
          res: G(["name"], [["kim"]]), done: "The name went in through its slot, as plain text: kim is logged in.",
          hints: ["Use a slot, not text in quotes.", "The slot for the name, like :pw is the slot for the password.", "AND name = :name;"]
        }
      }]
    }]
  };
})();
