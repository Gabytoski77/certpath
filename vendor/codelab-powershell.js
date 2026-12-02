/* MyNextCert Code Lab: PowerShell (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time PowerShell is opened in Code Lab. Plain data only: nothing here is run as code.

   Same lab format as vendor/codelab-bash.js (pipe, put), plus what PowerShell needs: a pipe part can carry objects
   (cols: the property names shown, rows: each object's values) instead of lines of text, and an object's property
   names show without quotes (pk). Variables keep their $ in the Stored box. Get-Content is one word when the code is
   colored (word). ' and " mean different things in PowerShell ("" fills in $variables), so they are different
   answers (strict). The lessons run in C:\Users\ana (Location is the folder PowerShell is in) and use only what
   both Windows PowerShell 5.1 (on most Windows computers) and PowerShell 7 have.
   tests/codelab_ps_trace.py runs every lab in real PowerShell and compares each step with what really happened. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  /* a short form of a login log: result, user, address. As text (auth.log) and as a table (auth.csv) */
  var AUTH = ["Failed root 203.0.113.9", "Accepted ana 10.0.0.5", "Failed admin 203.0.113.9", "Failed ana 198.51.100.4", "Failed root 203.0.113.9", "Accepted kim 10.0.0.8"];
  var AUTH3 = AUTH.slice(0, 3);
  var NOTES = ["check web01 at 09:00", "patch db01"];
  var HOME = "C:\\Users\\ana";
  var FAILS = AUTH.filter(function (t) { return t.indexOf("Failed") === 0; });
  /* the same kind of log as a table (auth.csv): one object per row once Import-Csv reads it */
  /* (rows are in A to Z order of first appearance, so Group-Object lists its groups the same way in Windows PowerShell 5.1,
     which keeps that order, and in PowerShell 7, which sorts them) */
  var CSV = ["Result,User,IP", "Accepted,admin,10.0.0.5", "Failed,ana,198.51.100.4", "Failed,root,203.0.113.9", "Failed,root,203.0.113.9", "Failed,root,203.0.113.9"];
  var COLS = ["Result", "User", "IP"];
  var ROWS = CSV.slice(1).map(function (t) { return t.split(","); });
  var FAILED = ROWS.filter(function (r) { return r[0] === "Failed"; });
  var ROOT = ROWS.filter(function (r) { return r[1] === "root"; });
  var USERS = ROWS.map(function (r) { return r[1]; });
  var IPS = ROWS.map(function (r) { return r[2]; });
  var ROOT_CSV = ['"Result","User","IP"'].concat(ROOT.map(function (r) { return '"' + r.join('","') + '"'; }));
  /* Windows Security log events saved as CSV: 4625 = a logon failed, 4624 = a logon worked */
  var SEC = ["Id,User,IP", "4625,ana,198.51.100.4", "4625,root,203.0.113.9", "4625,admin,203.0.113.9", "4625,admin,203.0.113.9", "4624,admin,203.0.113.9"];
  var SCOLS = ["Id", "User", "IP"];
  var SROWS = SEC.slice(1).map(function (t) { return t.split(","); });
  /* event 4688 (a program started) saved as CSV: who started it and its command line */
  var PROCS = ["User,Cmd", "ana,notepad.exe notes.txt", "kim,powershell .\\backup.ps1", "sam,powershell -enc ZABpAHIA", "ana,powershell -w hidden"];
  var PROWS = PROCS.slice(1).map(function (t) { return t.split(","); });
  /* what PowerShell prints for these tables (it lines the columns up to the longest value) */
  var TABLE_FAILED = ["Result User IP", "------ ---- --", "Failed ana  198.51.100.4", "Failed root 203.0.113.9", "Failed root 203.0.113.9", "Failed root 203.0.113.9"];
  var TABLE_NOTROOT = ["Result   User  IP", "------   ----  --", "Accepted admin 10.0.0.5", "Failed   ana   198.51.100.4"];
  var TABLE_ROOT = ["Result User IP", "------ ---- --", "Failed root 203.0.113.9", "Failed root 203.0.113.9", "Failed root 203.0.113.9"];
  var TABLE_USERIP = ["User  IP", "----  --", "admin 10.0.0.5", "ana   198.51.100.4", "root  203.0.113.9", "root  203.0.113.9", "root  203.0.113.9"];
  var TABLE_GRESULT = ["Count Name", "----- ----", "    1 Accepted", "    4 Failed"];
  var TABLE_GUSER = ["Count Name", "----- ----", "    1 admin", "    1 ana", "    3 root"];
  var TABLE_GIP = ["Count Name", "----- ----", "    1 10.0.0.5", "    1 198.51.100.4", "    3 203.0.113.9"];
  var TABLE_4625 = ["Id   User  IP", "--   ----  --", "4625 ana   198.51.100.4", "4625 root  203.0.113.9", "4625 admin 203.0.113.9", "4625 admin 203.0.113.9"];
  var TABLE_4624 = ["Id   User  IP", "--   ----  --", "4624 admin 203.0.113.9"];
  var TABLE_TOP = ["Count Name", "----- ----", "    3 203.0.113.9", "    1 198.51.100.4"];
  var TABLE_ENC = ["User Cmd", "---- ---", "sam  powershell -enc ZABpAHIA"];
  var TABLE_HIDDEN = ["User Cmd", "---- ---", "ana  powershell -w hidden"];
  /* SHA256 of tool.ps1 before and after the comment line is added (the trace checks them) */
  var HASH1 = "CFF9EB3FCC7DF81817CF5CEB7990323FB27868FAEA6972CA5C9DFF468487CF45", HASH2 = "D0B2F4C41B9EA3177338B9AE8040AEFD4FFD56F1F64316DBC00EFE2141261A3B";
  L.powershell = {
    id: "powershell", name: "PowerShell", tag: "PS",
    blurb: "Windows' command line. Objects, pipes and the logs a SOC reads.",
    kw: "if|else|elseif|foreach|in|while|function|return|[A-Za-z]+-[A-Za-z]+|dir|gc|cd|type",
    word: "[A-Za-z_]\\w*(?:-[A-Za-z]\\w*)*",
    pk: true, strict: true, tf: ["True", "False"],
    soon: [],
    units: [{
      id: "p1", name: "First commands",
      labs: [{
        id: "p1.1", title: "Put words on the screen", file: "hello.ps1", topic: "Write-Output",
        code: ['Write-Output "Shift started"', '"Shift started"', "Write-Output 'web01   up'", "Write-Output web01   up"],
        steps: [
          { ln: 1, out: "Shift started", cap: "Write-Output puts the text after it on the screen.",
            why: "PowerShell runs one command per line. Its name comes first; the rest is what it works on." },
          { ln: 2, out: "Shift started", cap: "Text on its own line prints too.",
            why: "Anything a line hands back that nothing else uses ends up on the screen. Scripts often skip Write-Output." },
          { ln: 3, out: "web01   up", cap: "Quotes keep the text exactly as written.",
            why: "Inside quotes the three spaces belong to one piece of text, so all of them print." },
          { ln: 4, out: ["web01", "up"], cap: "Without quotes: two separate items, one per line.",
            why: "PowerShell saw two words, web01 and up, and printed each on its own line. Use quotes for a sentence." }
        ],
        turn: {
          task: "Print exactly: Host web01 is down",
          code: ["Write-Output §0§"],
          chips: ['"Host web01 is down"', "Host web01 is down", "$Host web01 is down", '"Host web01 is down'],
          blanks: [{ ok: ['"Host web01 is down"', "'Host web01 is down'"], no: {
            "Host web01 is down": "Without quotes each word is its own item: Host, web01, is and down print on four lines.",
            "$Host web01 is down": "$Host is a variable PowerShell already uses: it holds the console itself. This prints a block about the console.",
            '"Host web01 is down': "The closing quote is missing, so PowerShell stops: the string is missing the terminator."
          } }],
          out: ["Host web01 is down"], done: "Write-Output printed the text inside the quotes as one line.",
          hints: ["Write-Output needs the text after it.", "Put the whole sentence inside one pair of quotes.", 'Write-Output "Host web01 is down"']
        }
      }, {
        id: "p1.2", title: "Commands are Verb-Noun", file: "verbs.ps1", topic: "Get-ChildItem, Get-Content",
        files: { "notes.txt": NOTES, "logs\\auth.log": AUTH3 },
        code: ["Get-ChildItem -Name", "Get-Content notes.txt", "Get-ChildItem logs -Name"],
        steps: [
          { ln: 1, out: ["logs", "notes.txt"], cap: "Get-ChildItem lists what is in this folder.",
            why: "Every command is a verb, a dash and a noun. Get is what to do; ChildItem is what to do it to: the items in a folder." },
          { ln: 2, out: NOTES, cap: "Get-Content prints the lines of a file.",
            why: "Same verb, new noun: Get the Content of notes.txt. Once you know the pattern, you can guess most names." },
          { ln: 3, out: ["auth.log"], cap: "Give it a folder's name to look inside without moving.",
            why: "-Name asks for just the names. Without it you get a table with dates and sizes too." }
        ],
        turn: {
          task: "Print the lines of notes.txt.",
          code: ["§0§ notes.txt"],
          chips: ["Get-Content", "Get-ChildItem", "Read-Content", "Get-Text"],
          blanks: [{ ok: ["Get-Content", "gc", "type"], no: {
            "Get-ChildItem": "Get-ChildItem shows the file itself (its name, date and size), not the lines inside it.",
            "Read-Content": "There is no Read-Content. PowerShell stops: the name is not recognized. The verb for reading is Get.",
            "Get-Text": "There is no Get-Text: the name is not recognized. The noun for what is inside a file is Content."
          } }],
          out: NOTES, done: "Get-Content printed both lines of the file.",
          hints: ["The verb is Get.", "The noun is what is inside the file: its Content.", "Get-Content notes.txt"]
        }
      }, {
        id: "p1.3", title: "Add parameters", file: "params.ps1", topic: "-Head, -Tail",
        files: { "auth.log": AUTH },
        code: ["Get-Content auth.log -Head 2", "Get-Content auth.log -Tail 1"],
        steps: [
          { ln: 1, out: AUTH.slice(0, 2), cap: "-Head 2 keeps only the first 2 lines.",
            why: "A word that starts with a dash is a parameter: an option that changes what the command does. 2 is its value." },
          { ln: 2, out: AUTH.slice(5), cap: "-Tail 1 keeps only the last line.",
            why: "New lines are added at the end of a log, so -Tail shows the newest events first." }
        ],
        turn: {
          task: "Print the last 2 lines of auth.log.",
          code: ["Get-Content auth.log §0§ 2"],
          chips: ["-Tail", "-Head", "Tail", "-Bottom"],
          blanks: [{ ok: ["-Tail"], no: {
            "-Head": "-Head keeps the first lines, not the last.",
            "Tail": "Without the dash it isn't a parameter. PowerShell stops: a positional parameter cannot be found for it.",
            "-Bottom": "Get-Content has no -Bottom. PowerShell stops: a parameter cannot be found that matches that name."
          } }],
          out: AUTH.slice(4), done: "-Tail 2 printed the 2 newest lines.",
          hints: ["A parameter starts with a dash.", "You want the end of the file: its tail.", "Get-Content auth.log -Tail 2"]
        }
      }, {
        id: "p1.4", title: "Move between folders", file: "move.ps1", topic: "Set-Location",
        files: { "notes.txt": NOTES, "logs\\auth.log": AUTH3 },
        code: ["Set-Location logs", "Get-ChildItem -Name", "Set-Location ..", "Get-ChildItem -Name"],
        steps: [
          { ln: 1, set: { Location: HOME + "\\logs" }, cap: "Set-Location moves into the logs folder.",
            why: "PowerShell is always in some folder: its location. Get-Location prints it. Commands work there." },
          { ln: 2, out: ["auth.log"], cap: "Now Get-ChildItem lists logs.",
            why: "With no folder's name, Get-ChildItem always lists the folder you are in." },
          { ln: 3, set: { Location: HOME }, cap: ".. means the folder one level up.",
            why: "From " + HOME + "\\logs, one level up is " + HOME + "." },
          { ln: 4, out: ["logs", "notes.txt"], cap: "Back where you started.",
            why: "Running a command in the wrong folder is a common mistake. Check where you are first." }
        ],
        turn: {
          task: "Move into the logs folder, then list it.",
          code: ["Set-Location §0§", "Get-ChildItem -Name"],
          chips: ["logs", "..", "auth.log", "Log"],
          blanks: [{ ok: ["logs", "logs\\", ".\\logs", "./logs"], no: {
            "..": "That goes up to C:\\Users instead of down into logs.",
            "auth.log": "auth.log is inside logs, not here. PowerShell stops: Cannot find path.",
            "Log": "There is no folder named Log here, so PowerShell stops: Cannot find path."
          } }],
          out: ["auth.log"], done: "Set-Location moved you, and Get-ChildItem listed the new folder.",
          hints: ["The folder you want is in the files panel.", "Set-Location takes the folder's name.", "Set-Location logs"]
        }
      }, {
        id: "p1.5", title: "Short names", file: "alias.ps1", topic: "aliases: dir, gc, cd",
        files: { "notes.txt": NOTES, "logs\\auth.log": AUTH3 },
        code: ["dir -Name", "gc notes.txt", "cd logs", "dir -Name"],
        steps: [
          { ln: 1, out: ["logs", "notes.txt"], cap: "dir is a short name for Get-ChildItem.",
            why: "A short name is an alias. dir, gc and cd exist so old Windows and Linux habits still work." },
          { ln: 2, out: NOTES, cap: "gc is short for Get-Content.",
            why: "Same command, fewer letters. Attackers use aliases a lot to keep commands short, so learn to read them." },
          { ln: 3, set: { Location: HOME + "\\logs" }, cap: "cd is short for Set-Location.",
            why: "Get-Alias cd shows what an alias really runs. In scripts you share, write the full name." },
          { ln: 4, out: ["auth.log"], cap: "dir again, now inside logs.",
            why: "Aliases take the same parameters as the full command." }
        ],
        turn: {
          task: "Use the short name to print the lines of notes.txt.",
          code: ["§0§ notes.txt"],
          chips: ["gc", "dir", "cd", "gl"],
          blanks: [{ ok: ["gc", "type", "Get-Content"], no: {
            "dir": "dir is Get-ChildItem: it shows the file's name, date and size, not its lines.",
            "cd": "cd is Set-Location. notes.txt is a file, not a folder, so PowerShell stops with an error.",
            "gl": "gl is Get-Location. It takes no file name, so it stops: a positional parameter cannot be found."
          } }],
          out: NOTES, done: "gc ran Get-Content.",
          hints: ["You want Get-Content's alias.", "It is the first letters of Get and Content.", "gc notes.txt"]
        }
      }]
    }, {
      id: "p2", name: "Variables and text",
      labs: [{
        id: "p2.1", title: "Store a value", file: "store.ps1", topic: "$variables",
        code: ['$server = "web01"', "$port = 443", "Write-Output $server", "$port"],
        steps: [
          { ln: 1, set: { "$server": "web01" }, cap: "$server now holds the text web01.",
            why: "A variable is a named box. In PowerShell its name always starts with $. = puts a value in the box." },
          { ln: 2, set: { "$port": 443 }, cap: "$port holds the number 443.",
            why: "No quotes, so 443 is stored as a number you can do math with, not as text." },
          { ln: 3, out: "web01", cap: "Write-Output prints what the box holds.",
            why: "PowerShell swaps $server for its value before the command runs." },
          { ln: 4, out: "443", cap: "A variable on its own line prints too.",
            why: "Like text on its own line: the value is handed back, so it lands on the screen." }
        ],
        turn: {
          task: "Store db01 in $server, then print it.",
          code: ['§0§ = "db01"', "$server"],
          chips: ["$server", "server", "$Host", "$ server"],
          blanks: [{ ok: ["$server", "$Server", "$SERVER"], no: {
            "server": "Without the $, PowerShell reads server as the name of a command: it is not recognized.",
            "$Host": "$Host is PowerShell's own variable for the console, and it is read-only. You can't store db01 there.",
            "$ server": "The $ must touch the name. With a space between, PowerShell stops with an error."
          } }],
          out: ["db01"], done: "$server holds db01 and printed it. Names ignore capitals: $Server is the same box.",
          hints: ["A variable's name starts with a sign.", "The sign is $, with no space before the name.", '$server = "db01"']
        }
      }, {
        id: "p2.2", title: "Double or single quotes", file: "quotes.ps1", topic: '" " and \' \'',
        code: ['$user = "root"', '"Failed login: $user"', "'Failed login: $user'", '"Tries: $(2 + 3)"'],
        steps: [
          { ln: 1, set: { "$user": "root" }, cap: "$user holds root.",
            why: "The next lines put it inside a sentence." },
          { ln: 2, out: "Failed login: root", cap: "Double quotes fill in $user.",
            why: "Inside \" \", PowerShell swaps every $name for its value. Most messages and log lines are built this way." },
          { ln: 3, out: "Failed login: $user", cap: "Single quotes keep $user as typed.",
            why: "Inside ' ', nothing is filled in. Use them when you mean the text exactly as written." },
          { ln: 4, out: "Tries: 5", cap: "$( ) runs code inside the text.",
            why: "Whatever is inside $( ) runs first, and its result goes into the sentence: here 2 + 3." }
        ],
        turn: {
          task: "Print Blocked root, using $user.",
          code: ['$user = "root"', "Write-Output §0§"],
          chips: ['"Blocked $user"', "'Blocked $user'", '"Blocked user"', '"Blocked $(user)"'],
          blanks: [{ ok: ['"Blocked $user"', '"Blocked $($user)"', '"Blocked ${user}"'], no: {
            "'Blocked $user'": "Single quotes don't fill anything in: this prints Blocked $user.",
            '"Blocked user"': "Without the $, user is just a word: this prints Blocked user.",
            '"Blocked $(user)"': "$( ) runs code: it runs a command named user, which is not recognized."
          } }],
          out: ["Blocked root"], done: "Double quotes filled in $user.",
          hints: ["You need quotes that fill in variables.", "Double quotes, with $user inside.", 'Write-Output "Blocked $user"']
        }
      }, {
        id: "p2.3", title: "Numbers and text", file: "math.ps1", topic: "+ with numbers and text",
        code: ["$fails = 4", "$fails + 1", '"4" + 1', '4 + "1"'],
        steps: [
          { ln: 1, set: { "$fails": 4 }, cap: "$fails holds the number 4.",
            why: "No quotes: a number." },
          { ln: 2, out: "5", cap: "Numbers add up: 5.",
            why: "+ - * / do math on numbers." },
          { ln: 3, out: "41", cap: "Text first: + joins text, so 41.",
            why: "The left side decides. \"4\" is text, so PowerShell turns 1 into text too and glues them together." },
          { ln: 4, out: "5", cap: "Number first: \"1\" becomes a number, so 5.",
            why: "Now the left side is a number, so PowerShell turns \"1\" into a number. Numbers read from files are often text." }
        ],
        turn: {
          task: "Store 4 so that $fails + 1 prints 5.",
          code: ["$fails = §0§", "$fails + 1"],
          chips: ["4", '"4"', "four", "'4'"],
          blanks: [{ ok: ["4"], no: {
            '"4"': "That stores text. Text first means + joins: this prints 41.",
            "four": "Without quotes, four is read as a command's name, and it is not recognized.",
            "'4'": "Single or double, quotes make text: this prints 41."
          } }],
          out: ["5"], done: "4 without quotes is a number, so + added.",
          hints: ["You want a number, not text.", "Numbers have no quotes.", "$fails = 4"]
        }
      }, {
        id: "p2.4", title: "Lists", file: "list.ps1", topic: "arrays, [ ]",
        code: ['$hosts = "web01","db01","app01"', "$hosts[0]", "$hosts[-1]", "$hosts.Count"],
        steps: [
          { ln: 1, set: { "$hosts": ["web01", "db01", "app01"] }, cap: "Commas make a list of 3 items.",
            why: "A list (an array) keeps items in order. Each has a position, starting at 0." },
          { ln: 2, out: "web01", cap: "[0] is the first item.",
            why: "Counting starts at 0, so the first item is [0] and the third is [2]." },
          { ln: 3, out: "app01", cap: "[-1] is the last item.",
            why: "Negative positions count from the end. Handy when you don't know how long a list is." },
          { ln: 4, out: "3", cap: ".Count says how many items there are.",
            why: "Every list has a Count. Counting failed logins is often just a .Count." }
        ],
        turn: {
          task: "Print db01 from the list.",
          code: ['$hosts = "web01","db01","app01"', "$hosts[§0§]"],
          chips: ["1", "2", "0", '"db01"'],
          blanks: [{ ok: ["1", "-2"], no: {
            "2": "Counting starts at 0: [2] is the third item, app01.",
            "0": "[0] is the first item, web01.",
            '"db01"': "Inside [ ] goes a position, not the item. The list has nothing at \"db01\", so nothing prints."
          } }],
          out: ["db01"], done: "db01 is the second item: position 1.",
          hints: ["Positions start at 0.", "db01 is the second item.", "$hosts[1]"]
        }
      }, {
        id: "p2.5", title: "Split a line", file: "split.ps1", topic: "-split",
        code: ['$line = "Failed root 203.0.113.9"', '$parts = $line -split " "', "$parts[2]", "$parts.Count"],
        steps: [
          { ln: 1, set: { "$line": "Failed root 203.0.113.9" }, cap: "$line holds one line of a login log.",
            why: "Result, user, address, split by spaces. Logs are often lines like this." },
          { ln: 2, set: { "$parts": ["Failed", "root", "203.0.113.9"] }, cap: "-split \" \" cuts it at each space: a list.",
            why: "-split takes the text on its left and cuts it wherever it finds the text on its right." },
          { ln: 3, out: "203.0.113.9", cap: "[2] is the third piece: the address.",
            why: "Now each part of the log line has its own position." },
          { ln: 4, out: "3", cap: "3 pieces.",
            why: "-join does the opposite: $parts -join \",\" glues them back with commas." }
        ],
        turn: {
          task: "Print the user (root) from $line.",
          code: ['$line = "Failed root 203.0.113.9"', '($line -split " ")[§0§]'],
          chips: ["1", "0", "2", '"root"'],
          blanks: [{ ok: ["1", "-2"], no: {
            "0": "[0] is the first piece: Failed.",
            "2": "[2] is the third piece: the address.",
            '"root"': "Inside [ ] goes a position, not the piece. There is nothing at \"root\", so nothing prints."
          } }],
          out: ["root"], done: "The user is the second piece: position 1.",
          hints: ["The user is the second word.", "Positions start at 0.", '($line -split " ")[1]']
        }
      }]
    }, {
      id: "p3", name: "Objects and the pipeline",
      labs: [{
        id: "p3.1", title: "Objects have properties", file: "object.ps1", topic: "Import-Csv, .Property",
        files: { "auth.csv": CSV },
        code: ["$e = (Import-Csv auth.csv)[0]", "$e.User", "$e.IP", "$e"],
        steps: [
          { ln: 1, set: { "$e": { Result: "Accepted", User: "admin", IP: "10.0.0.5" } }, cap: "$e holds the first row, as an object.",
            why: "Import-Csv reads a table. Each row becomes an object; each column becomes one of its properties." },
          { ln: 2, out: "admin", cap: ".User opens one property.",
            why: "A dot then a property's name. Bash cuts text into fields; PowerShell hands you named fields." },
          { ln: 3, out: "10.0.0.5", cap: ".IP gives the address.",
            why: "No counting columns: you ask for the value by its name." },
          { ln: 4, out: ["Result   User  IP", "------   ----  --", "Accepted admin 10.0.0.5"], cap: "On its own, an object prints as a little table.",
            why: "Property names on top, values below. Get-Member lists every property an object has." }
        ],
        turn: {
          task: "Print the address in $e.",
          code: ["$e = (Import-Csv auth.csv)[0]", "$e.§0§"],
          chips: ["IP", "User", "Address", "[2]"],
          blanks: [{ ok: ["IP", "ip", "Ip"], no: {
            "User": "That is the user, admin.",
            "Address": "No property is named Address. PowerShell gives no error: it just prints nothing. Check the names.",
            "[2]": "An object's values have names, not positions. This prints nothing."
          } }],
          out: ["10.0.0.5"], done: "The property's name was IP.",
          hints: ["Look at the column names in auth.csv.", "The address column is IP.", "$e.IP"]
        }
      }, {
        id: "p3.2", title: "Filter objects", file: "where.ps1", topic: "Where-Object",
        files: { "auth.csv": CSV },
        code: ["Import-Csv auth.csv |", "  Where-Object Result -eq Failed", "Import-Csv auth.csv |", "  Where-Object User -ne root"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Where-Object Result -eq Failed", cols: COLS, rows: FAILED }],
            out: TABLE_FAILED, cap: "| hands 5 objects to Where-Object; 4 come out.",
            why: "Where-Object keeps an object only when its test is True. -eq means equals." },
          { ln: [3, 4], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Where-Object User -ne root", cols: COLS, rows: [ROWS[0], ROWS[1]] }],
            out: TABLE_NOTROOT, cap: "-ne means not equal: everyone but root.",
            why: "In Bash, a pipe carries lines of text. In PowerShell it carries whole objects, so you filter by name." }
        ],
        turn: {
          task: "Keep only root's rows.",
          code: ["Import-Csv auth.csv |", "  Where-Object User §0§ root"],
          chips: ["-eq", "=", "==", "-ne"],
          blanks: [{ ok: ["-eq", "-like"], no: {
            "=": "= stores a value; it doesn't compare. Where-Object doesn't know it and stops with an error.",
            "==": "PowerShell doesn't use == to compare. Where-Object stops with an error. Use -eq.",
            "-ne": "-ne keeps everyone except root."
          } }],
          out: TABLE_ROOT, done: "-eq kept the 3 rows where User is root.",
          hints: ["PowerShell compares with a dash and two letters.", "The letters stand for equals.", "Where-Object User -eq root"]
        }
      }, {
        id: "p3.3", title: "Pick properties", file: "select.ps1", topic: "Select-Object",
        files: { "auth.csv": CSV },
        code: ["Import-Csv auth.csv |", "  Select-Object User, IP", "Import-Csv auth.csv |", "  Select-Object -Expand IP"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Select-Object User, IP", cols: ["User", "IP"], rows: ROWS.map(function (r) { return r.slice(1); }) }],
            out: TABLE_USERIP, cap: "Select-Object keeps only User and IP.",
            why: "Still objects, just with fewer properties. Like picking columns in a spreadsheet." },
          { ln: [3, 4], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Select-Object -Expand IP", out: IPS }],
            out: IPS, cap: "-Expand hands on just the values: plain text.",
            why: "-Expand is short for -ExpandProperty: a parameter's start is enough when no other one starts the same way." }
        ],
        turn: {
          task: "Print only the users, as plain text.",
          code: ["Import-Csv auth.csv |", "  Select-Object §0§ User"],
          chips: ["-ExpandProperty", "-Property", "-First", "-Unique"],
          blanks: [{ ok: ["-ExpandProperty", "-Expand"], no: {
            "-Property": "That keeps User as a property, so a table with a User heading prints.",
            "-First": "-First wants a number of objects. PowerShell stops: Cannot convert User to a number.",
            "-Unique": "-Unique drops repeats but keeps objects, so a table with a heading prints."
          } }],
          out: USERS, done: "-ExpandProperty handed on just the text.",
          hints: ["You want the values, not objects.", "The parameter expands one property.", "Select-Object -ExpandProperty User"]
        }
      }, {
        id: "p3.4", title: "Sort", file: "sort.ps1", topic: "Sort-Object",
        files: { "auth.csv": CSV },
        code: ["Import-Csv auth.csv |", "  Select-Object -Expand User |", "  Sort-Object", "Import-Csv auth.csv |", "  Select-Object -Expand User |", "  Sort-Object -Unique"],
        steps: [
          { ln: [1, 2, 3], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Select-Object -Expand User", out: USERS }, { cmd: "Sort-Object", out: ["admin", "ana", "root", "root", "root"] }],
            out: ["admin", "ana", "root", "root", "root"], cap: "Sort-Object puts the users in A to Z order.",
            why: "A pipe can have many parts. Each one hands what it made to the next." },
          { ln: [4, 5, 6], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Select-Object -Expand User", out: USERS }, { cmd: "Sort-Object -Unique", out: ["admin", "ana", "root"] }],
            out: ["admin", "ana", "root"], cap: "-Unique keeps each name once.",
            why: "A quick way to see which accounts show up in a log." }
        ],
        turn: {
          task: "Print the users from Z to A.",
          code: ["Import-Csv auth.csv |", "  Select-Object -Expand User |", "  Sort-Object §0§"],
          chips: ["-Descending", "-Reverse", "-Unique", "Descending"],
          blanks: [{ ok: ["-Descending", "-Desc"], no: {
            "-Reverse": "Sort-Object has no -Reverse. PowerShell stops: a parameter cannot be found with that name.",
            "-Unique": "-Unique still sorts A to Z, and drops the repeats.",
            "Descending": "Without the dash, it is read as a property to sort by. Text has none by that name, so nothing moves."
          } }],
          out: ["root", "root", "root", "ana", "admin"], done: "-Descending sorted from Z to A.",
          hints: ["It's a parameter, with a dash.", "Going down: descending.", "Sort-Object -Descending"]
        }
      }, {
        id: "p3.5", title: "Count by group", file: "group.ps1", topic: "Group-Object",
        files: { "auth.csv": CSV },
        code: ["Import-Csv auth.csv |", "  Group-Object Result -NoElement", "Import-Csv auth.csv |", "  Group-Object User -NoElement"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Group-Object Result -NoElement", cols: ["Count", "Name"], rows: [["1", "Accepted"], ["4", "Failed"]] }],
            out: TABLE_GRESULT, cap: "Group-Object counts the rows for each Result.",
            why: "One object per group: Count is how many, Name is the value. -NoElement leaves out the rows themselves." },
          { ln: [3, 4], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Group-Object User -NoElement", cols: ["Count", "Name"], rows: [["1", "admin"], ["1", "ana"], ["3", "root"]] }],
            out: TABLE_GUSER, cap: "Per user: root shows up 3 times.",
            why: "Bash needs sort | uniq -c for this. Group-Object does it in one step." }
        ],
        turn: {
          task: "Count the rows for each address.",
          code: ["Import-Csv auth.csv |", "  Group-Object §0§ -NoElement"],
          chips: ["IP", "User", "Count", "-IP"],
          blanks: [{ ok: ["IP", "ip"], no: {
            "User": "That counts per user, not per address.",
            "Count": "The rows have no Count property, so they all land in one group with no name.",
            "-IP": "The property's name goes without a dash. PowerShell stops: a parameter cannot be found."
          } }],
          out: TABLE_GIP, done: "203.0.113.9 shows up 3 times.",
          hints: ["Group by the column that holds the address.", "It's named IP.", "Group-Object IP -NoElement"]
        }
      }]
    }, {
      id: "p4", name: "Files and searching",
      labs: [{
        id: "p4.1", title: "Search text", file: "search.ps1", topic: "Select-String",
        files: { "auth.log": AUTH },
        code: ["Get-Content auth.log |", "  Select-String Failed", "Get-Content auth.log |", "  Select-String 203.0.113.9"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Get-Content auth.log", out: AUTH }, { cmd: "Select-String Failed", out: FAILS }],
            out: FAILS, cap: "Select-String keeps the lines that hold Failed.",
            why: "It works like grep in Linux. Here the pipe carries text: Get-Content hands on one line at a time." },
          { ln: [3, 4], pipe: [{ cmd: "Get-Content auth.log", out: AUTH }, { cmd: "Select-String 203.0.113.9", out: [AUTH[0], AUTH[2], AUTH[4]] }],
            out: [AUTH[0], AUTH[2], AUTH[4]], cap: "Every line from one address: 3 failures.",
            why: "The search is a pattern where . means any letter. Add -SimpleMatch to look for the exact text." }
        ],
        turn: {
          task: "Find the lines about kim.",
          code: ["Get-Content auth.log |", "  Select-String §0§"],
          chips: ["Kim", "-CaseSensitive Kim", "grep kim", "Accepted"],
          blanks: [{ ok: ["kim", "Kim", "KIM", '"kim"', "'kim'"], no: {
            "-CaseSensitive Kim": "The log says kim in small letters. With -CaseSensitive, Kim doesn't match, so nothing prints.",
            "grep kim": "grep is Linux. Select-String reads grep as the pattern and kim as a file to search, then stops with an error.",
            "Accepted": "That finds both logins that worked, not only kim's."
          } }],
          out: [AUTH[5]], done: "Select-String ignores capitals unless you ask, so Kim found kim.",
          hints: ["Search for the user's name.", "Capitals don't matter to Select-String.", "Select-String kim"]
        }
      }, {
        id: "p4.2", title: "Write a file", file: "write.ps1", topic: "Add-Content, Set-Content",
        files: { "hosts.txt": ["web01", "db01"] },
        code: ["Get-Content hosts.txt", 'Add-Content hosts.txt "app01"', "Get-Content hosts.txt", 'Set-Content hosts.txt "dc01"', "Get-Content hosts.txt"],
        steps: [
          { ln: 1, out: ["web01", "db01"], cap: "hosts.txt holds 2 lines.",
            why: "Get-Content reads; the next commands write." },
          { ln: 2, put: { "hosts.txt": ["web01", "db01", "app01"] }, cap: "Add-Content adds a line at the end.",
            why: "What was there stays. Use it for logs and lists that grow." },
          { ln: 3, out: ["web01", "db01", "app01"], cap: "Now 3 lines.",
            why: "The new line is last." },
          { ln: 4, put: { "hosts.txt": ["dc01"] }, cap: "Set-Content replaces everything.",
            why: "Careful: the old lines are gone, with no warning." },
          { ln: 5, out: ["dc01"], cap: "Only dc01 is left.",
            why: "Add keeps, Set replaces. Mixing them up is an easy way to lose data." }
        ],
        turn: {
          task: "Add app01 to the end of hosts.txt, keeping what is there.",
          code: ['§0§ hosts.txt "app01"', "Get-Content hosts.txt"],
          chips: ["Add-Content", "Set-Content", "Out-Content", "Get-Content"],
          blanks: [{ ok: ["Add-Content"], no: {
            "Set-Content": "Set-Content replaces the file: only app01 would be left.",
            "Out-Content": "There is no Out-Content: the name is not recognized.",
            "Get-Content": "Get-Content only reads. It has no place for app01, so it stops: a positional parameter cannot be found."
          } }],
          out: ["web01", "db01", "app01"], done: "Add-Content kept both lines and added app01.",
          hints: ["You want to add, not replace.", "The verb is Add.", 'Add-Content hosts.txt "app01"']
        }
      }, {
        id: "p4.3", title: "Is the file there?", file: "check.ps1", topic: "Test-Path",
        files: { "auth.log": AUTH3 },
        code: ["Test-Path auth.log", "Test-Path old.log", "$ok = Test-Path auth.log", "$ok"],
        steps: [
          { ln: 1, out: "True", cap: "auth.log is here: True.",
            why: "Test-Path answers one question: is there something at this path? True or False." },
          { ln: 2, out: "False", cap: "There is no old.log: False.",
            why: "A missing log can matter: attackers clear logs to hide what they did." },
          { ln: 3, set: { "$ok": true }, cap: "The answer can be stored, like any value.",
            why: "True and False are values too. A script stores the answer and decides what to do next." },
          { ln: 4, out: "True", cap: "$ok holds True.",
            why: "In code you write them as $true and $false." }
        ],
        turn: {
          task: "Print True if auth.log is there.",
          code: ["§0§ auth.log"],
          chips: ["Test-Path", "Get-Content", "Find-Path", "Get-Item"],
          blanks: [{ ok: ["Test-Path"], no: {
            "Get-Content": "That prints the file's lines, not True.",
            "Find-Path": "There is no Find-Path: the name is not recognized.",
            "Get-Item": "Get-Item shows the file's details (name, date, size), not True."
          } }],
          out: ["True"], done: "Test-Path found it.",
          hints: ["The verb is Test.", "You are testing a path.", "Test-Path auth.log"]
        }
      }, {
        id: "p4.4", title: "Save objects as CSV", file: "export.ps1", topic: "Export-Csv",
        files: { "auth.csv": CSV },
        code: ["Import-Csv auth.csv |", "  Where-Object User -eq root |", "  Export-Csv root.csv -NoType", "Get-Content root.csv"],
        steps: [
          { ln: [1, 2, 3], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "Where-Object User -eq root", cols: COLS, rows: ROOT }, { cmd: "Export-Csv root.csv -NoType", out: [] }],
            put: { "root.csv": ROOT_CSV }, cap: "Export-Csv writes the 3 objects into root.csv.",
            why: "The opposite of Import-Csv. -NoType (short for -NoTypeInformation) stops Windows PowerShell 5.1 adding a #TYPE line." },
          { ln: 4, out: ROOT_CSV, cap: "A CSV file: a heading line, then one line per object.",
            why: "Export-Csv puts quotes around every value. Excel and other tools open it as a table." }
        ],
        turn: {
          task: "Save root's rows in root.csv as a CSV file.",
          code: ["Import-Csv auth.csv |", "  Where-Object User -eq root |", "  §0§ root.csv -NoType", "Get-Content root.csv"],
          chips: ["Export-Csv", "Out-File", "Set-Content", "Import-Csv"],
          blanks: [{ ok: ["Export-Csv"], no: {
            "Out-File": "Out-File has no -NoType. PowerShell stops: a parameter cannot be found that matches it.",
            "Set-Content": "Set-Content has no -NoType either: a parameter cannot be found.",
            "Import-Csv": "Import-Csv reads a CSV; it can't write one. A parameter cannot be found for -NoType."
          } }],
          out: ROOT_CSV, done: "Export-Csv wrote a heading and 3 rows.",
          hints: ["The opposite of Import-Csv.", "The verb is Export.", "Export-Csv root.csv -NoType"]
        }
      }, {
        id: "p4.5", title: "A file's fingerprint", file: "hash.ps1", topic: "Get-FileHash",
        files: { "tool.ps1": ["Write-Output 'hello'"] },
        code: ["(Get-FileHash tool.ps1).Hash", 'Add-Content tool.ps1 "# hi"', "(Get-FileHash tool.ps1).Hash"],
        steps: [
          { ln: 1, out: HASH1, cap: "Get-FileHash makes a fingerprint of the file: its hash.",
            why: "SHA256 turns the file's bytes into 64 letters and digits. The same file always gives the same hash." },
          { ln: 2, put: { "tool.ps1": ["Write-Output 'hello'", "# hi"] }, cap: "Add one tiny comment line.",
            why: "Nothing the script does changes. Only its bytes do." },
          { ln: 3, out: HASH2, cap: "A completely different hash.",
            why: "Analysts look up a hash on sites like VirusTotal to see if a file is known malware, and to prove it wasn't changed." }
        ],
        turn: {
          task: "Print the SHA256 hash of tool.ps1.",
          code: ["(Get-FileHash tool.ps1).§0§"],
          chips: ["Hash", "Path", "Algorithm", "SHA256"],
          blanks: [{ ok: ["Hash", "hash"], no: {
            "Path": "Path is where the file is, not its fingerprint.",
            "Algorithm": "That prints the method used, SHA256, not the hash itself.",
            "SHA256": "No property is named SHA256, so nothing prints. The value is in Hash."
          } }],
          out: [HASH1], done: "Same file, same hash as line 1 of the lab.",
          hints: ["Get-FileHash hands back an object.", "The property you want is named after what it holds.", "(Get-FileHash tool.ps1).Hash"]
        }
      }]
    }, {
      id: "p5", name: "Decisions and loops",
      labs: [{
        id: "p5.1", title: "Compare values", file: "compare.ps1", topic: "-gt, -eq, -ceq",
        code: ["$fails = 4", "$fails -gt 3", "$fails -eq 5", '"ROOT" -eq "root"', '"ROOT" -ceq "root"'],
        steps: [
          { ln: 1, set: { "$fails": 4 }, cap: "$fails holds 4.", why: "The next lines ask questions about it." },
          { ln: 2, out: "True", cap: "-gt means greater than: 4 > 3 is True.",
            why: "PowerShell compares with words: -gt -ge -lt -le, -eq (equal) and -ne (not equal). > sends output to a file instead." },
          { ln: 3, out: "False", cap: "-eq means equal: 4 is not 5.",
            why: "A comparison gives True or False." },
          { ln: 4, out: "True", cap: "-eq ignores capitals: ROOT and root are equal.",
            why: "Handy for user names, which Windows also treats this way." },
          { ln: 5, out: "False", cap: "-ceq checks capitals too: now they differ.",
            why: "The c means case-sensitive. There is -clike and -cmatch too." }
        ],
        turn: {
          task: "Print True when $fails is 3 or more.",
          code: ["$fails = 3", "$fails §0§ 3"],
          chips: ["-ge", "-gt", ">=", "-lt"],
          blanks: [{ ok: ["-ge", "-eq"], no: {
            "-gt": "3 is not greater than 3: this prints False.",
            ">=": "> sends output into a file, so nothing prints. Compare with -ge.",
            "-lt": "-lt means less than: False."
          } }],
          out: ["True"], done: "-ge means greater than or equal.",
          hints: ["3 or more: greater than, or equal.", "The two letters are g and e.", "$fails -ge 3"]
        }
      }, {
        id: "p5.2", title: "If and else", file: "if.ps1", topic: "if, else",
        code: ["$fails = 5", "if ($fails -ge 3) {", '  "Lock the account"', "} else {", '  "Keep watching"', "}"],
        steps: [
          { ln: 1, set: { "$fails": 5 }, cap: "$fails holds 5.", why: "Five failed logins for one account." },
          { ln: 2, ask: "$fails -ge 3", is: true, cap: "if asks: is 5 -ge 3? True.",
            why: "The test goes in ( ). When it is True, the lines in the first { } run." },
          { ln: 3, out: "Lock the account", cap: "So this line runs.",
            why: "The else part is skipped. Only one of the two parts ever runs." }
        ],
        turn: {
          task: "Print Keep watching when $fails is under 3.",
          code: ["$fails = 1", "if ($fails §0§ 3) {", '  "Keep watching"', "}"],
          chips: ["-lt", "-gt", "<", "-eq"],
          blanks: [{ ok: ["-lt", "-le"], no: {
            "-gt": "1 is not greater than 3, so nothing prints.",
            "<": "< isn't a comparison in PowerShell. It stops with an error.",
            "-eq": "1 is not 3, so nothing prints."
          } }],
          out: ["Keep watching"], done: "-lt means less than.",
          hints: ["Under 3 means less than 3.", "The two letters are l and t.", "if ($fails -lt 3) {"]
        }
      }, {
        id: "p5.3", title: "Match patterns", file: "like.ps1", topic: "-like, -match",
        code: ['$file = "invoice.pdf.exe"', '$file -like "*.exe"', '$file -like "*.pdf"', '$file -match "pdf\\.exe$"'],
        steps: [
          { ln: 1, set: { "$file": "invoice.pdf.exe" }, cap: "A file name from an email attachment.",
            why: "Windows hides the last extension by default, so this shows up as invoice.pdf. An old malware trick." },
          { ln: 2, out: "True", cap: "-like with * : any text, then .exe. True.",
            why: "* stands for any text, ? for one letter. -like checks the whole name." },
          { ln: 3, out: "False", cap: "It doesn't end in .pdf: False.",
            why: "Whatever it pretends to be, the file is a program." },
          { ln: 4, out: "True", cap: "-match uses a pattern (a regex): True.",
            why: "In a regex \\. is a real dot and $ is the end. Patterns can match far more than *." }
        ],
        turn: {
          task: "Print True if $file ends in .exe.",
          code: ['$file = "invoice.pdf.exe"', "$file -like §0§"],
          chips: ['"*.exe"', '".exe"', '"*.pdf"', '"exe*"'],
          blanks: [{ ok: ['"*.exe"', "'*.exe'", '"*exe"'], no: {
            '".exe"': "Without *, -like wants the whole name to be .exe: False.",
            '"*.pdf"': "The name ends in .exe, not .pdf: False.",
            '"exe*"': "That asks for a name that starts with exe: False."
          } }],
          out: ["True"], done: "* matched invoice.pdf, then .exe matched the end.",
          hints: ["Anything, then .exe.", "* stands for any text.", '$file -like "*.exe"']
        }
      }, {
        id: "p5.4", title: "Do it for each item", file: "foreach.ps1", topic: "foreach",
        code: ['$hosts = "web01","db01"', "foreach ($h in $hosts) {", '  "Scanning $h"', "}", '"2 hosts done"'],
        steps: [
          { ln: 1, set: { "$hosts": ["web01", "db01"] }, cap: "A list of 2 hosts.", why: "The loop will visit each one." },
          { ln: 2, set: { "$h": "web01" }, cap: "foreach puts the first item in $h.",
            why: "The lines in { } run once for each item. $h holds the item for this pass." },
          { ln: 3, out: "Scanning web01", cap: "The body runs with web01.", why: "$h is filled in." },
          { ln: 3, set: { "$h": "db01" }, out: "Scanning db01", cap: "Next pass: $h holds db01, and the body runs again.",
            why: "One line of code, run once per host." },
          { ln: 5, out: "2 hosts done", cap: "No items left: the line after the loop runs.",
            why: "Loops let a script do the same check on 2 hosts or 2,000." }
        ],
        turn: {
          task: "Print Ping web01 and Ping db01.",
          code: ['$hosts = "web01","db01"', "foreach (§0§ in $hosts) {", '  "Ping $h"', "}"],
          chips: ["$h", "h", "$hosts", "$_"],
          blanks: [{ ok: ["$h", "$H"], no: {
            "h": "foreach needs a variable, with its $. PowerShell stops with an error.",
            "$hosts": "The loop would use $hosts for each item, and $h stays empty: this prints Ping twice with no host.",
            "$_": "$h stays empty, so this prints Ping twice with no host. The body uses $h."
          } }],
          out: ["Ping web01", "Ping db01"], done: "Each pass, $h held the next host.",
          hints: ["The body uses $h.", "Put the same variable in the foreach line.", "foreach ($h in $hosts) {"]
        }
      }, {
        id: "p5.5", title: "A block for each object", file: "each.ps1", topic: "ForEach-Object, $_",
        files: { "auth.csv": CSV },
        code: ['"web01","db01" |', '  ForEach-Object { "Ping $_" }', "Import-Csv auth.csv |", "  ForEach-Object { $_.User }"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: '"web01","db01"', out: ["web01", "db01"] }, { cmd: 'ForEach-Object { "Ping $_" }', out: ["Ping web01", "Ping db01"] }],
            out: ["Ping web01", "Ping db01"], cap: "ForEach-Object runs the { } block once per item.",
            why: "$_ is the item coming through the pipe right now. It's foreach, in pipe form." },
          { ln: [3, 4], pipe: [{ cmd: "Import-Csv auth.csv", cols: COLS, rows: ROWS }, { cmd: "ForEach-Object { $_.User }", out: USERS }],
            out: USERS, cap: "With objects, $_.User is the current object's user.",
            why: "% is its alias. Attackers write % { } and ? { } (Where-Object) to keep commands short." }
        ],
        turn: {
          task: "Print each address.",
          code: ["Import-Csv auth.csv |", "  ForEach-Object { §0§.IP }"],
          chips: ["$_", "$IP", "_", "$auth"],
          blanks: [{ ok: ["$_", "$PSItem"], no: {
            "$IP": "No variable named $IP holds anything, so nothing prints. The current object is $_.",
            "_": "Without the $, _.IP is read as a command's name: it is not recognized.",
            "$auth": "There is no $auth variable: nothing prints. The current object is $_."
          } }],
          out: IPS, done: "$_ held each object in turn.",
          hints: ["Inside the block, one variable holds the current object.", "Its name is just an underscore.", "ForEach-Object { $_.IP }"]
        }
      }]
    }, {
      id: "p6", name: "Project: find the attacker",
      labs: [{
        id: "p6.1", title: "Logon event IDs", file: "events.ps1", topic: "4625, 4624",
        files: { "security.csv": SEC },
        code: ["Import-Csv security.csv |", "  Where-Object Id -eq 4625", "Import-Csv security.csv |", "  Where-Object Id -eq 4624"],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Import-Csv security.csv", cols: SCOLS, rows: SROWS }, { cmd: "Where-Object Id -eq 4625", cols: SCOLS, rows: SROWS.slice(0, 4) }],
            out: TABLE_4625, cap: "4625: a logon that failed. 4 of them.",
            why: "Windows' Security log gives each kind of event a number. These rows came from it, saved as CSV." },
          { ln: [3, 4], pipe: [{ cmd: "Import-Csv security.csv", cols: SCOLS, rows: SROWS }, { cmd: "Where-Object Id -eq 4624", cols: SCOLS, rows: SROWS.slice(4) }],
            out: TABLE_4624, cap: "4624: a logon that worked.",
            why: "On a real computer: Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} reads them live." }
        ],
        turn: {
          task: "Show the logons that worked.",
          code: ["Import-Csv security.csv |", "  Where-Object Id -eq §0§"],
          chips: ["4624", "4625", "4720", "Success"],
          blanks: [{ ok: ["4624"], no: {
            "4625": "4625 is a failed logon.",
            "4720": "4720 means an account was created. There are none here, so nothing prints.",
            "Success": "Id holds numbers. No row's Id is Success, so nothing prints."
          } }],
          out: TABLE_4624, done: "admin logged in from 203.0.113.9. Remember that address.",
          hints: ["Success and failure have numbers one apart.", "Failed is 4625.", "Where-Object Id -eq 4624"]
        }
      }, {
        id: "p6.2", title: "Who failed the most?", file: "top.ps1", topic: "Group-Object, Sort-Object",
        files: { "security.csv": SEC },
        code: ["Import-Csv security.csv |", "  Where-Object Id -eq 4625 |", "  Group-Object IP -NoElement |", "  Sort-Object Count -Descending"],
        steps: [
          { ln: [1, 2, 3, 4], pipe: [{ cmd: "Import-Csv security.csv", cols: SCOLS, rows: SROWS }, { cmd: "Where-Object Id -eq 4625", cols: SCOLS, rows: SROWS.slice(0, 4) },
            { cmd: "Group-Object IP -NoElement", cols: ["Count", "Name"], rows: [["1", "198.51.100.4"], ["3", "203.0.113.9"]] }, { cmd: "Sort-Object Count -Descending", cols: ["Count", "Name"], rows: [["3", "203.0.113.9"], ["1", "198.51.100.4"]] }],
            out: TABLE_TOP, cap: "Failures per address, the most on top.",
            why: "Filter, group, sort: the same three steps answer most \"who did this the most\" questions." }
        ],
        turn: {
          task: "Put the address with the most failures on top.",
          code: ["Import-Csv security.csv |", "  Where-Object Id -eq 4625 |", "  Group-Object IP -NoElement |", "  Sort-Object Count §0§"],
          chips: ["-Descending", "-Unique", "Descending", "-Reverse"],
          blanks: [{ ok: ["-Descending", "-Desc"], no: {
            "-Unique": "-Unique sorts from small to big: 1 first, 3 last.",
            "Descending": "Without the dash it's read as a second property to sort by: still 1 first.",
            "-Reverse": "Sort-Object has no -Reverse: a parameter cannot be found."
          } }],
          out: TABLE_TOP, done: "203.0.113.9 failed 3 times.",
          hints: ["Big numbers first.", "Going down: descending.", "Sort-Object Count -Descending"]
        }
      }, {
        id: "p6.3", title: "Read a hidden command", file: "decode.ps1", topic: "-EncodedCommand",
        code: ['$b = "dwBoAG8AYQBtAGkA"', "$x = [Convert]::FromBase64String(", "  $b)", "$u = [Text.Encoding]::Unicode", "$u.GetString($x)"],
        steps: [
          { ln: 1, set: { "$b": "dwBoAG8AYQBtAGkA" }, cap: "Text an attacker ran as: powershell -enc dwBo...",
            why: "-EncodedCommand (-enc) runs a command written in base64, so it can't be read at a glance. A big red flag." },
          { ln: [2, 3], set: { "$x": [119, 0, 104, 0, 111, 0, 97, 0, 109, 0, 105, 0] }, cap: "FromBase64String turns it back into bytes.",
            why: "Base64 is not encryption: anyone can undo it. A ( ) can carry on to the next line." },
          { ln: [4, 5], out: "whoami", cap: "Read as Unicode text, the bytes say: whoami.",
            why: "-enc uses Unicode (2 bytes per letter, hence the 0s). whoami is a classic first command after a break-in." }
        ],
        turn: {
          task: "Decode the command in $b.",
          code: ['$b = "aQBwAGMAbwBuAGYAaQBnAA=="', "$x = [Convert]::FromBase64String(", "  $b)", "$u = [Text.Encoding]::§0§", "$u.GetString($x)"],
          chips: ["Unicode", "Base64", "Secret", "Hidden"],
          blanks: [{ ok: ["Unicode", "unicode"], no: {
            "Base64": "Text.Encoding has no Base64, so $u holds nothing. You cannot call a method on a null-valued expression.",
            "Secret": "There is no Secret encoding: $u holds nothing, and line 5 stops with an error.",
            "Hidden": "There is no Hidden encoding: $u holds nothing, and line 5 stops with an error."
          } }],
          out: ["ipconfig"], done: "The attacker ran ipconfig: looking at the network.",
          hints: ["-enc always uses the same text encoding.", "2 bytes per letter: Unicode.", "[Text.Encoding]::Unicode"]
        }
      }, {
        id: "p6.4", title: "Spot odd command lines", file: "procs.ps1", topic: "4688, -like",
        files: { "procs.csv": PROCS },
        code: ["Import-Csv procs.csv |", '  Where-Object Cmd -like "*-enc*"'],
        steps: [
          { ln: [1, 2], pipe: [{ cmd: "Import-Csv procs.csv", cols: ["User", "Cmd"], rows: PROWS }, { cmd: 'Where-Object Cmd -like "*-enc*"', cols: ["User", "Cmd"], rows: [PROWS[2]] }],
            out: TABLE_ENC, cap: "Only one program started with -enc: sam's.",
            why: "Event 4688 logs every program started, with its command line. These rows came from it." }
        ],
        turn: {
          task: "Find the PowerShell that ran in a hidden window.",
          code: ["Import-Csv procs.csv |", "  Where-Object Cmd -like §0§"],
          chips: ['"*hidden*"', '"hidden"', '"*-enc*"', '"hidden*"'],
          blanks: [{ ok: ['"*hidden*"', "'*hidden*'", '"*-w hidden"'], no: {
            '"hidden"': "Without *, the whole command line must be just hidden. Nothing prints.",
            '"*-enc*"': "That finds the encoded command, not the hidden window.",
            '"hidden*"': "That wants the command line to start with hidden. Nothing prints."
          } }],
          out: TABLE_HIDDEN, done: "-w hidden hides the window from the user. Another red flag.",
          hints: ["hidden is in the middle of the text.", "Put * on both sides.", 'Where-Object Cmd -like "*hidden*"']
        }
      }, {
        id: "p6.5", title: "Project: the report", file: "report.ps1", topic: "all together",
        files: { "security.csv": SEC },
        code: ["$bad = Import-Csv security.csv |", "  Where-Object Id -eq 4625 |", "  Group-Object IP -NoElement |", "  Where-Object Count -ge 3 |", "  Select-Object -Expand Name",
          "Import-Csv security.csv |", "  Where-Object Id -eq 4624 |", "  Where-Object IP -eq $bad", 'Set-Content todo.txt "Block $bad"'],
        steps: [
          { ln: [1, 2, 3, 4, 5], pipe: [{ cmd: "Import-Csv security.csv", cols: SCOLS, rows: SROWS }, { cmd: "Where-Object Id -eq 4625", cols: SCOLS, rows: SROWS.slice(0, 4) },
            { cmd: "Group-Object IP -NoElement", cols: ["Count", "Name"], rows: [["1", "198.51.100.4"], ["3", "203.0.113.9"]] }, { cmd: "Where-Object Count -ge 3", cols: ["Count", "Name"], rows: [["3", "203.0.113.9"]] },
            { cmd: "Select-Object -Expand Name", out: ["203.0.113.9"] }],
            set: { "$bad": "203.0.113.9" }, cap: "$bad holds the address with 3 or more failures.",
            why: "Many failures from one address in a short time is a brute-force attack: guessing passwords." },
          { ln: [6, 7, 8], pipe: [{ cmd: "Import-Csv security.csv", cols: SCOLS, rows: SROWS }, { cmd: "Where-Object Id -eq 4624", cols: SCOLS, rows: SROWS.slice(4) }, { cmd: "Where-Object IP -eq $bad", cols: SCOLS, rows: SROWS.slice(4) }],
            out: TABLE_4624, cap: "Then the same address logged in as admin.",
            why: "Failures, then a success: the guessing worked. This is the finding to report right away." },
          { ln: 9, put: { "todo.txt": ["Block 203.0.113.9"] }, cap: "The next step goes into a file for the team.",
            why: "Then: block the address, reset admin's password, and check what admin did after logging in." }
        ],
        turn: {
          task: "Keep only addresses with 3 or more failures.",
          code: ["$bad = Import-Csv security.csv |", "  Where-Object Id -eq 4625 |", "  Group-Object IP -NoElement |", "  Where-Object Count §0§ 3 |", "  Select-Object -Expand Name", "$bad"],
          chips: ["-ge", "-gt", "-lt", "-ne"],
          blanks: [{ ok: ["-ge", "-eq"], no: {
            "-gt": "3 is not greater than 3, so no address is kept and nothing prints.",
            "-lt": "That keeps the address with fewer than 3: 198.51.100.4.",
            "-ne": "That keeps every address that did not fail exactly 3 times: 198.51.100.4."
          } }],
          out: ["203.0.113.9"], done: "You found the attacker's address with one pipe. Code Lab PowerShell: done.",
          hints: ["3 or more.", "Greater than or equal.", "Where-Object Count -ge 3"]
        }
      }]
    }]
  };
})();
