/* MyNextCert Code Lab: Python (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time Code Lab opens. Plain data only: nothing here is run as code.

   A lab has two parts.
   "Watch it run": code (the lines) + steps. Each step says which line just ran (ln, counted from 1), what it stored
   (set: name -> value; a string shows in quotes, a list [..] shows as a row of boxes, a dictionary {..} as key -> value
   rows), what it printed (out), one short caption (cap) and one plain sentence about the line (why). Optional:
   at (name -> the position or key an arrow points at) and, for a line that tests something, ask (the test with its
   values filled in; it must be real Python) + is (true or false). tests/test_codelab.py runs every lab in real Python
   and compares each step with what really happened.
   "Your turn": code with blanks written as §0§, §1§..., the chips to pick from, and per blank: ok (the right answers;
   at least one must be a chip, so the lab can be done without typing) and no (why a wrong chip is wrong).
   hints are always three: a nudge, a bigger nudge, the answer. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  L.python = {
    id: "python", name: "Python", tag: "Py",
    blurb: "Reads close to plain English. Good for scripts and log work.",
    soon: ["Functions", "Reading files and logs", "Project: failed-login report"],
    units: [{
      id: "u1", name: "Print and variables",
      labs: [{
        id: "u1.1", title: "Put words on the screen", file: "hello.py", topic: "print()",
        code: ['print("Shift started")', 'print("3 alerts waiting")', 'print(3)'],
        steps: [
          { ln: 1, out: "Shift started", cap: "print() puts the text on the screen.",
            why: "Text goes inside quotes. Python calls text in quotes a string." },
          { ln: 2, out: "3 alerts waiting", cap: "Each print() starts a new line.",
            why: "This 3 is inside the quotes, so it is only part of the text." },
          { ln: 3, out: "3", cap: "A number needs no quotes.",
            why: "Without quotes, 3 is a number Python can do math with. It prints the same way." }
        ],
        turn: {
          task: "Make the script print the host name web01 as text.",
          code: ["print(§0§)"],
          chips: ['"web01"', "web01", '"web 01"'],
          blanks: [{ ok: ['"web01"', "'web01'"], no: {
            "web01": "Without quotes, Python looks for a variable named web01. There isn't one, so it stops with a NameError.",
            '"web 01"': "That prints web 01 with a space in it. The host name has no space."
          } }],
          out: ["web01"], done: "The quotes tell Python this is text, so it prints it as written.",
          hints: ["Text needs something around it.", "Put the host name inside double quotes.", 'print("web01")']
        }
      }, {
        id: "u1.2", title: "Give a value a name", file: "variables.py", topic: "variables",
        code: ['host = "web01"', "port = 443", "print(host)", "print(port)"],
        steps: [
          { ln: 1, set: { host: "web01" }, cap: 'host now holds "web01".',
            why: "The = sign stores the value on its right under the name on its left. That name is a variable." },
          { ln: 2, set: { port: 443 }, cap: "port now holds the number 443.",
            why: "443 has no quotes, so Python stores it as a number, not as text." },
          { ln: 3, out: "web01", cap: "print(host) shows what host holds.",
            why: "host has no quotes here, so Python looks up the variable and prints its value." },
          { ln: 4, out: "443", cap: "The same happens for port.",
            why: "Python looks up port, finds 443 and prints it." }
        ],
        turn: {
          task: "Store the IP address 10.0.0.7 in a variable named ip, then print it.",
          code: ['§0§ = "10.0.0.7"', "print(§1§)"],
          chips: ["ip", '"ip"', "IP", "10.0.0.7"],
          blanks: [{ ok: ["ip"], no: {
            '"ip"': "A name in quotes is text, not a variable. Python can't store a value in a piece of text.",
            "IP": "Python treats capital and small letters as different names. The task asks for ip.",
            "10.0.0.7": "That is the value. The left side of = needs the name."
          } }, { ok: ["ip"], no: {
            '"ip"': "With quotes it prints the two letters ip, not the address.",
            "IP": "No variable named IP exists, so Python stops with a NameError. Names are case-sensitive.",
            "10.0.0.7": "Python can't read 10.0.0.7 as a number (too many dots), so it stops with a SyntaxError. Use the variable."
          } }],
          out: ["10.0.0.7"], done: "You stored the address once and used it by name.",
          hints: ["A variable name goes on the left of the = sign.", "Use the same name, with no quotes, in both blanks.", 'ip = "10.0.0.7" and then print(ip)']
        }
      }, {
        id: "u1.3", title: "A variable can change", file: "update.py", topic: "new value",
        code: ['status = "open"', "print(status)", 'status = "closed"', "print(status)"],
        steps: [
          { ln: 1, set: { status: "open" }, cap: 'status holds "open".',
            why: "The ticket starts as open." },
          { ln: 2, out: "open", cap: "It prints the value it holds right now.",
            why: "Python looks up status and finds open." },
          { ln: 3, set: { status: "closed" }, cap: 'status now holds "closed". The old value is gone.',
            why: "Using = again replaces what the variable holds. It keeps only the newest value." },
          { ln: 4, out: "closed", cap: "Same code as line 2, different result.",
            why: "print(status) always shows what status holds at that moment." }
        ],
        turn: {
          task: "The alert level starts at low. Change it to high before it prints.",
          code: ['level = "low"', "§0§ = §1§", "print(level)"],
          chips: ["level", '"high"', "high", '"low"', "Level"],
          blanks: [{ ok: ["level"], no: {
            "Level": "A capital L makes a new, different variable. level would still hold low.",
            '"high"': "The name goes on the left of =. The new value goes on the right.",
            "high": "The left side needs the name of the variable you are changing.",
            '"low"': "The left side needs the name of the variable you are changing."
          } }, { ok: ['"high"', "'high'"], no: {
            "high": "Without quotes, Python looks for a variable named high. There isn't one, so it stops with a NameError.",
            '"low"': "That stores low again, so nothing changes.",
            "level": "That stores level into itself, so nothing changes.",
            "Level": "No variable named Level exists, so Python stops with a NameError."
          } }],
          out: ["high"], done: "The second = replaced low with high.",
          hints: ["Line 2 has the same shape as line 1: name = value.", "Left blank: the variable's name. Right blank: the new text, in quotes.", 'level = "high"']
        }
      }, {
        id: "u1.4", title: "Do math with variables", file: "count.py", topic: "numbers",
        code: ["failed = 2", "failed = failed + 1", "total = failed * 10", "print(failed)", "print(total)"],
        steps: [
          { ln: 1, set: { failed: 2 }, cap: "failed holds 2.",
            why: "Two failed logins so far." },
          { ln: 2, set: { failed: 3 }, cap: "failed was 2. 2 + 1 = 3, so failed now holds 3.",
            why: "Python works out the right side first (failed + 1), then stores the answer back in failed." },
          { ln: 3, set: { total: 30 }, cap: "3 * 10 = 30, stored in total.",
            why: "The * sign means multiply. failed itself does not change on this line." },
          { ln: 4, out: "3", cap: "failed holds 3.",
            why: "It prints the newest value, not the 2 it started with." },
          { ln: 5, out: "30", cap: "total holds 30.",
            why: "Python looks up total and prints it." }
        ],
        turn: {
          task: "Each scan checks 5 hosts. Work out how many hosts 4 scans check, store it in checked and print it.",
          code: ["scans = 4", "checked = scans §0§ §1§", "print(checked)"],
          chips: ["*", "+", "x", "5", '"5"'],
          blanks: [{ ok: ["*"], no: {
            "+": "The + sign adds: 4 + 5 = 9. Four scans of 5 hosts each is a multiply.",
            "x": "Python multiplies with *, not with the letter x.",
            "5": "This blank needs a math sign between scans and the number.",
            '"5"': "This blank needs a math sign between scans and the number."
          } }, { ok: ["5"], no: {
            '"5"': "In quotes, 5 is text. 4 * \"5\" repeats the text and gives 5555, not 20.",
            "*": "This blank needs the number of hosts per scan.",
            "+": "This blank needs the number of hosts per scan.",
            "x": "This blank needs the number of hosts per scan."
          } }],
          out: ["20"], done: "4 * 5 = 20, stored in checked and printed.",
          hints: ["Four groups of five is a multiply.", "Python's multiply sign is *. The number has no quotes.", "checked = scans * 5"]
        }
      }, {
        id: "u1.5", title: "Print text and values together", file: "report.py", topic: "print with commas",
        code: ['host = "web01"', "failed = 3", 'print("Host:", host)', 'print(host, "had", failed, "failed logins")'],
        steps: [
          { ln: 1, set: { host: "web01" }, cap: 'host holds "web01".',
            why: "The name of the server." },
          { ln: 2, set: { failed: 3 }, cap: "failed holds 3.",
            why: "How many logins failed." },
          { ln: 3, out: "Host: web01", cap: "Commas let print() show several things on one line.",
            why: "\"Host:\" is text in quotes and host is a variable. print() puts one space between them." },
          { ln: 4, out: "web01 had 3 failed logins", cap: "Text and variables mixed: four pieces, one line.",
            why: "Each comma adds one space. The number 3 prints next to the text with no extra work." }
        ],
        turn: {
          task: "Use the two variables to print this line: user admin on port 22",
          code: ['user = "admin"', "port = 22", 'print("user", §0§, "on port", §1§)'],
          chips: ["user", '"user"', "port", '"port"'],
          blanks: [{ ok: ["user"], no: {
            '"user"': "In quotes it prints the word user again, not admin.",
            "port": "That prints 22 here. This spot needs the name stored in user.",
            '"port"': "In quotes it prints the word port. This spot needs the variable user."
          } }, { ok: ["port"], no: {
            '"port"': "In quotes it prints the word port, not 22.",
            "user": "That prints admin again. This spot needs the number stored in port.",
            '"user"': "In quotes it prints the word user. This spot needs the variable port."
          } }],
          out: ["user admin on port 22"], done: "Variables without quotes print their values. Text in quotes prints as written.",
          hints: ["A variable name without quotes prints its value.", "First blank: the variable holding admin. Second blank: the variable holding 22.", 'print("user", user, "on port", port)']
        }
      }]
    }, {
      id: "u2", name: "Numbers and text",
      labs: [{
        id: "u2.1", title: "Whole numbers and decimals", file: "numbers.py", topic: "int and float",
        code: ["alerts = 12", "hours = 8", "rate = alerts / hours", "print(rate)", "print(alerts // hours)", "print(alerts % hours)"],
        steps: [
          { ln: 1, set: { alerts: 12 }, cap: "alerts holds 12, a whole number.",
            why: "Python calls a whole number an integer, or int for short." },
          { ln: 2, set: { hours: 8 }, cap: "hours holds 8.",
            why: "Another whole number." },
          { ln: 3, set: { rate: 1.5 }, cap: "12 / 8 = 1.5, stored in rate.",
            why: "The / sign divides and always gives a number with a decimal point. Python calls that a float." },
          { ln: 4, out: "1.5", cap: "rate holds 1.5 alerts per hour.",
            why: "Python looks up rate and prints it." },
          { ln: 5, out: "1", cap: "// divides and drops everything after the point.",
            why: "12 // 8 is 1. Use // when only whole things count, like full hours." },
          { ln: 6, out: "4", cap: "% gives what is left over: 12 - 8 = 4.",
            why: "8 fits into 12 once, and 4 is left. The % sign is called modulo." }
        ],
        turn: {
          task: "An outage lasted 90 minutes. Print how many full hours that is.",
          code: ["minutes = 90", "print(minutes §0§ 60)"],
          chips: ["//", "/", "%", "*"],
          blanks: [{ ok: ["//"], no: {
            "/": "One slash gives 1.5. The task asks for full hours only, so the half has to go.",
            "%": "% gives what is left over after the full hours: 30. The task asks for the hours.",
            "*": "The * sign multiplies: 90 * 60 = 5400."
          } }],
          out: ["1"], done: "90 // 60 = 1 full hour. The 30 minutes left over are dropped.",
          hints: ["Two of these signs divide. One of them keeps only the whole part.", "It is the divide sign, typed twice.", "print(minutes // 60)"]
        }
      }, {
        id: "u2.2", title: "Join text together", file: "join.py", topic: "+ with text",
        code: ['user = "jsmith"', 'domain = "example.com"', 'email = user + "@" + domain', "print(email)", 'print("-" * 10)'],
        steps: [
          { ln: 1, set: { user: "jsmith" }, cap: 'user holds "jsmith".',
            why: "A user name, stored as text." },
          { ln: 2, set: { domain: "example.com" }, cap: 'domain holds "example.com".',
            why: "The part of an email address after the @ sign." },
          { ln: 3, set: { email: "jsmith@example.com" }, cap: "Three pieces of text become one.",
            why: "With text, + glues the pieces end to end. It adds no spaces of its own." },
          { ln: 4, out: "jsmith@example.com", cap: "email holds the joined text.",
            why: "Python looks up email and prints it." },
          { ln: 5, out: "----------", cap: "Text * 10 repeats the text 10 times.",
            why: "A quick way to draw a line across a report." }
        ],
        turn: {
          task: "Build the file name auth.log from the two variables and print it.",
          code: ['name = "auth"', 'ext = "log"', "print(name + §0§ + ext)"],
          chips: ['"."', ".", '" . "', '","'],
          blanks: [{ ok: ['"."'], no: {
            ".": "Without quotes the dot is not text. Python stops with a SyntaxError.",
            '" . "': "That adds a space on each side: auth . log. A file name has none.",
            '","': "That puts a comma between them: auth,log."
          } }],
          out: ["auth.log"], done: "Three pieces of text, glued with +.",
          hints: ["The piece in the middle is text too.", "A single dot, inside quotes.", 'print(name + "." + ext)']
        }
      }, {
        id: "u2.3", title: "Numbers and text don't mix", file: "convert.py", topic: "str() and int()",
        code: ["port = 443", 'label = "Port " + str(port)', "print(label)", 'typed = "22"', "next_port = int(typed) + 1", "print(next_port)"],
        steps: [
          { ln: 1, set: { port: 443 }, cap: "port holds the number 443.",
            why: "No quotes, so it is a number." },
          { ln: 2, set: { label: "Port 443" }, cap: 'str(port) turns 443 into the text "443".',
            why: "The + sign can't join text to a number. str() makes the number into text first." },
          { ln: 3, out: "Port 443", cap: "label holds one piece of text.",
            why: "Python looks up label and prints it." },
          { ln: 4, set: { typed: "22" }, cap: 'typed holds the text "22", not the number 22.',
            why: "What a person types or a script reads from a file arrives as text, even when it looks like a number." },
          { ln: 5, set: { next_port: 23 }, cap: "int(typed) turns the text into the number 22. 22 + 1 = 23.",
            why: "int() makes text into a whole number, so you can do math with it." },
          { ln: 6, out: "23", cap: "next_port holds the number 23.",
            why: "Python looks up next_port and prints it." }
        ],
        turn: {
          task: "Print this line: 5 alerts",
          code: ["count = 5", 'print(§0§ + " alerts")'],
          chips: ["str(count)", "count", "int(count)", '"count"'],
          blanks: [{ ok: ["str(count)"], no: {
            "count": "count is a number. Python can't use + on a number and text, so it stops with a TypeError.",
            "int(count)": "int() gives a number, and count already is one. Number + text stops with a TypeError.",
            '"count"': "In quotes it prints the word count, not 5."
          } }],
          out: ["5 alerts"], done: "str() made the number into text, so + could join the two.",
          hints: ["Both sides of + must be text.", "One of these turns a number into text.", 'print(str(count) + " alerts")']
        }
      }, {
        id: "u2.4", title: "Clean up text", file: "clean.py", topic: "strip, lower, upper",
        code: ['raw = "  Admin "', "name = raw.strip()", "print(name)", "print(name.lower())", "print(name.upper())", "print(len(name))"],
        steps: [
          { ln: 1, set: { raw: "  Admin " }, cap: "raw has spaces at both ends.",
            why: "Text copied out of a log often has extra spaces around it." },
          { ln: 2, set: { name: "Admin" }, cap: ".strip() cuts the spaces off both ends.",
            why: "A dot after a variable runs a tool that belongs to its value. That kind of tool is called a method." },
          { ln: 3, out: "Admin", cap: "name holds the clean text.",
            why: "raw still has its spaces. strip() made a new, clean copy." },
          { ln: 4, out: "admin", cap: ".lower() gives a copy in small letters.",
            why: "name itself still holds Admin. Lowercase both sides before you compare two names." },
          { ln: 5, out: "ADMIN", cap: ".upper() gives a copy in capital letters.",
            why: "The same idea, the other way around." },
          { ln: 6, out: "5", cap: "len() counts the characters: A, d, m, i, n is 5.",
            why: "len is short for length. A space counts as a character too." }
        ],
        turn: {
          task: "Two logs spell this user differently. Print the name in small letters.",
          code: ['user = "JSmith"', "print(user.§0§())"],
          chips: ["lower", "upper", "strip", "len"],
          blanks: [{ ok: ["lower"], no: {
            "upper": "That prints JSMITH. The task asks for small letters.",
            "strip": ".strip() only cuts spaces off the ends. The capital letters stay.",
            "len": "len is not written after a dot. It goes around the text: len(user)."
          } }],
          out: ["jsmith"], done: "user.lower() gave a copy in small letters.",
          hints: ["Small letters are also called lowercase.", "The method's name is the first half of the word lowercase.", "print(user.lower())"]
        }
      }, {
        id: "u2.5", title: "Fill in a sentence", file: "fstring.py", topic: "f-strings",
        code: ['host = "web01"', "failed = 3", 'print(f"{host}: {failed} failed logins")', 'print(f"Next check: {failed + 1}")'],
        steps: [
          { ln: 1, set: { host: "web01" }, cap: 'host holds "web01".',
            why: "The name of the server." },
          { ln: 2, set: { failed: 3 }, cap: "failed holds 3.",
            why: "How many logins failed." },
          { ln: 3, out: "web01: 3 failed logins", cap: "The f before the quotes fills in {host} and {failed}.",
            why: "This is an f-string. Python swaps each {name} for the value that name holds." },
          { ln: 4, out: "Next check: 4", cap: "Math works inside the braces too: 3 + 1 = 4.",
            why: "Python works out failed + 1 first, then puts the answer into the text." }
        ],
        turn: {
          task: "Print this line using the variable: Scan of db02 done",
          code: ['host = "db02"', "print(§0§)"],
          chips: ['f"Scan of {host} done"', '"Scan of {host} done"', 'f"Scan of host done"'],
          blanks: [{ ok: ['f"Scan of {host} done"'], no: {
            '"Scan of {host} done"': "Without the f, Python prints the braces as written: Scan of {host} done.",
            'f"Scan of host done"': "Without braces, host is only a word in the text. It prints Scan of host done."
          } }],
          out: ["Scan of db02 done"], done: "The f turned on the braces, and {host} became db02.",
          hints: ["Two things are needed: a letter before the quotes, and braces.", "f before the quotes, and { } around the variable name.", 'print(f"Scan of {host} done")']
        }
      }]
    }, {
      id: "u3", name: "If, elif, else",
      labs: [{
        id: "u3.1", title: "True or False", file: "compare.py", topic: "comparisons",
        code: ["failed = 5", "limit = 3", "print(failed > limit)", "print(failed == limit)", "print(failed != limit)"],
        steps: [
          { ln: 1, set: { failed: 5 }, cap: "failed holds 5.",
            why: "Five failed logins." },
          { ln: 2, set: { limit: 3 }, cap: "limit holds 3.",
            why: "The most failures we accept." },
          { ln: 3, out: "True", ask: "5 > 3", is: true, cap: "Is 5 greater than 3? Yes, so the answer is True.",
            why: "A comparison asks a yes-or-no question. Python answers True or False." },
          { ln: 4, out: "False", ask: "5 == 3", is: false, cap: "== asks: are they equal? 5 is not 3, so False.",
            why: "Two equal signs compare. One equal sign stores. Mixing them up is a very common slip." },
          { ln: 5, out: "True", ask: "5 != 3", is: true, cap: "!= asks: are they different? Yes, so True.",
            why: "!= means not equal." }
        ],
        turn: {
          task: "Print True when the port is exactly 22.",
          code: ["port = 22", "print(port §0§ 22)"],
          chips: ["==", "=", "!=", ">"],
          blanks: [{ ok: ["=="], no: {
            "=": "One = sign stores a value. It can't ask a question, so Python stops with an error here.",
            "!=": "!= asks if they are different. 22 and 22 are the same, so it prints False.",
            ">": "> asks if port is greater than 22. It is equal, not greater, so it prints False."
          } }],
          out: ["True"], done: "== compared the two values, and they match.",
          hints: ["You are comparing, not storing.", "The compare sign is the equal sign typed twice.", "print(port == 22)"]
        }
      }, {
        id: "u3.2", title: "Run a line only if...", file: "if.py", topic: "if",
        code: ["failed = 5", "if failed >= 3:", '    print("Lock the account")', 'print("Check done")'],
        steps: [
          { ln: 1, set: { failed: 5 }, cap: "failed holds 5.",
            why: "Five failed logins." },
          { ln: 2, ask: "5 >= 3", is: true, cap: "5 >= 3 is True, so the indented line will run.",
            why: "if checks a test. The line ends with a colon, and the lines that belong to it are indented 4 spaces." },
          { ln: 3, out: "Lock the account", cap: "This line runs because the test was True.",
            why: "The indent is how Python knows the line belongs to the if. With a False test it is skipped." },
          { ln: 4, out: "Check done", cap: "Not indented, so it always runs.",
            why: "This line sits outside the if. It runs whether the test was True or False." }
        ],
        turn: {
          task: "Print Off hours only when hour is less than 6.",
          code: ["hour = 4", "if hour §0§ 6§1§", '    print("Off hours")'],
          chips: ["<", ">", ":", ";"],
          blanks: [{ ok: ["<"], no: {
            ">": "> means greater than. 4 is not greater than 6, so nothing would print.",
            ":": "This spot needs a comparison sign between hour and 6.",
            ";": "This spot needs a comparison sign between hour and 6."
          } }, { ok: [":"], no: {
            ";": "An if line ends with a colon (:), not a semicolon. Python stops with a SyntaxError.",
            "<": "This spot needs the sign that ends an if line.",
            ">": "This spot needs the sign that ends an if line."
          } }],
          out: ["Off hours"], done: "4 < 6 is True, so the indented line ran.",
          hints: ["First blank: a comparison sign. Second blank: what every if line ends with.", "Less than is <. An if line ends with a colon.", "if hour < 6:"]
        }
      }, {
        id: "u3.3", title: "Either this or that", file: "else.py", topic: "if / else",
        code: ["port = 8080", "if port == 443:", '    print("Encrypted web")', "else:", '    print("Check this port")', 'print("Done")'],
        steps: [
          { ln: 1, set: { port: 8080 }, cap: "port holds 8080.",
            why: "The port a connection used." },
          { ln: 2, ask: "8080 == 443", is: false, cap: "8080 is not 443, so the test is False.",
            why: "When the test is False, Python skips the indented line under the if." },
          { ln: 5, out: "Check this port", cap: "The test was False, so the line under else runs.",
            why: "else has no test of its own. It catches every case the if did not." },
          { ln: 6, out: "Done", cap: "Back outside the if / else. This always runs.",
            why: "Exactly one of the two indented lines ran. Never both, never neither." }
        ],
        turn: {
          task: "mfa is False: the user skipped the second sign-in step. Make the code print Flag it.",
          code: ["mfa = False", "if mfa:", '    print("OK")', "§0§", '    print("Flag it")'],
          chips: ["else:", "else", "elif:", "if:"],
          blanks: [{ ok: ["else:"], no: {
            "else": "The colon is missing. Python stops with a SyntaxError.",
            "elif:": "elif needs a test before the colon, like elif x > 3:. Python stops with a SyntaxError.",
            "if:": "if needs a test before the colon. Python stops with a SyntaxError."
          } }],
          out: ["Flag it"], done: "mfa is False, so the if line was skipped and the else line ran.",
          hints: ["You need the word that means: in every other case.", "It ends with a colon, like the if line.", "else:"]
        }
      }, {
        id: "u3.4", title: "More than two choices", file: "elif.py", topic: "elif",
        code: ["score = 55", "if score >= 80:", '    level = "high"', "elif score >= 50:", '    level = "medium"', "else:", '    level = "low"', "print(level)"],
        steps: [
          { ln: 1, set: { score: 55 }, cap: "score holds 55.",
            why: "A risk score from 0 to 100." },
          { ln: 2, ask: "55 >= 80", is: false, cap: "55 >= 80 is False. Python moves on to the next test.",
            why: "Python checks the tests from the top down and stops at the first one that is True." },
          { ln: 4, ask: "55 >= 50", is: true, cap: "55 >= 50 is True, so this block runs.",
            why: "elif is short for else if. It is only checked when every test above it was False." },
          { ln: 5, set: { level: "medium" }, cap: 'level now holds "medium".',
            why: "This line runs because its elif test was True." },
          { ln: 8, out: "medium", cap: "else was skipped: a test above it was already True.",
            why: "Only one block in an if / elif / else chain ever runs." }
        ],
        turn: {
          task: "Critical starts at severity 8 and warning starts at 4. Fill in the two numbers.",
          code: ["sev = 9", "if sev >= §0§:", '    print("critical")', "elif sev >= §1§:", '    print("warning")', "else:", '    print("info")'],
          chips: ["8", "4", "0", "10"],
          blanks: [{ ok: ["8"], no: {
            "4": "With 4 here, a severity of 5 would print critical. Critical starts at 8.",
            "0": "Every severity is 0 or more, so everything would print critical.",
            "10": "9 >= 10 is False, so a severity of 9 would not print critical."
          } }, { ok: ["4"], no: {
            "8": "The line above already caught 8 and up. Warning starts at 4.",
            "0": "With 0 here, a severity of 1 would print warning. Warning starts at 4.",
            "10": "A severity of 5 is not 10 or more, so it would print info instead of warning."
          } }],
          out: ["critical"], done: "9 >= 8 is True, so the first block ran and the rest were skipped.",
          hints: ["The highest level is tested first.", "First blank: where critical starts. Second blank: where warning starts.", "if sev >= 8: and then elif sev >= 4:"]
        }
      }, {
        id: "u3.5", title: "Two tests at once", file: "and_or.py", topic: "and, or, not",
        code: ["hour = 2", "admin = True", "if admin and hour < 6:", '    print("Admin login at night")', "if hour < 6 or hour > 22:", '    print("Outside work hours")', "if not admin:", '    print("Normal user")'],
        steps: [
          { ln: 1, set: { hour: 2 }, cap: "hour holds 2 (2 in the morning).",
            why: "The hour of a login, on a 24-hour clock." },
          { ln: 2, set: { admin: true }, cap: "admin holds True.",
            why: "True and False are values too. They have a capital first letter and no quotes." },
          { ln: 3, ask: "True and 2 < 6", is: true, cap: "Both sides are True, so and gives True.",
            why: "and is True only when both tests are True." },
          { ln: 4, out: "Admin login at night", cap: "The test was True, so this line runs.",
            why: "It needed both things at once: an admin, and before 6." },
          { ln: 5, ask: "2 < 6 or 2 > 22", is: true, cap: "The left side is True. For or, one True side is enough.",
            why: "or is True when at least one of the tests is True." },
          { ln: 6, out: "Outside work hours", cap: "The test was True, so this line runs.",
            why: "2 is before 6, and that alone was enough." },
          { ln: 7, ask: "not True", is: false, cap: "not flips True to False, so the line under it is skipped.",
            why: "not turns True into False and False into True." }
        ],
        turn: {
          task: "Print Flag only when the login failed and it also came from outside.",
          code: ["failed = True", "outside = True", "if failed §0§ outside:", '    print("Flag")'],
          chips: ["and", "or", "not", "&&"],
          blanks: [{ ok: ["and"], no: {
            "or": "or would also flag a failed login from inside, or a good login from outside. The task needs both.",
            "not": "not goes in front of one test to flip it. It can't join two tests, so Python stops with a SyntaxError.",
            "&&": "Some languages write && for this. Python uses a plain word."
          } }],
          out: ["Flag"], done: "Both were True, so and gave True.",
          hints: ["Both things must be true at once.", "It is the same word you would say in English.", "if failed and outside:"]
        }
      }]
    }, {
      id: "u4", name: "Loops",
      labs: [{
        id: "u4.1", title: "Do it for each item", file: "for.py", topic: "for",
        code: ["ports = [22, 80, 443]", "for port in ports:", '    print("Scan", port)', 'print("Done")'],
        steps: [
          { ln: 1, set: { ports: [22, 80, 443] }, cap: "ports holds a list: three values in one variable.",
            why: "Square brackets make a list. The small number under each box is that item's position." },
          { ln: 2, set: { port: 22 }, at: { ports: 0 }, cap: "First pass: port holds the first item, 22.",
            why: "for takes the items one at a time. On each pass it puts the next item in port." },
          { ln: 3, out: "Scan 22", at: { ports: 0 }, cap: "The indented line runs with port holding 22.",
            why: "The indented lines are the loop's body. They run once for each item." },
          { ln: 2, set: { port: 80 }, at: { ports: 1 }, cap: "Second pass: port now holds 80.",
            why: "The loop went back to the top and took the next item." },
          { ln: 3, out: "Scan 80", at: { ports: 1 }, cap: "The same line runs again, with a different value.",
            why: "You wrote print() once. The loop runs it as many times as there are items." },
          { ln: 2, set: { port: 443 }, at: { ports: 2 }, cap: "Third pass: port holds 443, the last item.",
            why: "The arrow in the picture shows which item the loop is on." },
          { ln: 3, out: "Scan 443", at: { ports: 2 }, cap: "The body runs one last time.",
            why: "Three items, three passes." },
          { ln: 4, out: "Done", cap: "No items left, so the loop is over.",
            why: "A line that is not indented runs once, after the loop has finished." }
        ],
        turn: {
          task: "Print each user name on its own line.",
          code: ['users = ["ana", "raj", "kim"]', "for §0§ in users:", "    print(§1§)"],
          chips: ["user", "users", '"user"'],
          blanks: [{ ok: ["user"], no: {
            "users": "That reuses the list's own name for a single item, which throws the list away. Give the item its own name.",
            '"user"': "A name in quotes is text. for needs a variable to put each item in, so Python stops with a SyntaxError."
          } }, { ok: ["user"], no: {
            "users": "That prints the whole list on every pass, not one name.",
            '"user"': "In quotes it prints the word user three times."
          } }],
          out: ["ana", "raj", "kim"], done: "The loop put each name in user, one at a time, and printed it.",
          hints: ["The loop needs a name for one item at a time.", "Use the same name, with no quotes, in both blanks.", "for user in users: and then print(user)"]
        }
      }, {
        id: "u4.2", title: "Count with range()", file: "range.py", topic: "range()",
        code: ["for n in range(3):", '    print("Attempt", n)', 'print("Stopped after", n)'],
        steps: [
          { ln: 1, set: { n: 0 }, cap: "range(3) counts 0, 1, 2. The first value is 0.",
            why: "range(3) gives three numbers. It starts at 0 and stops before 3." },
          { ln: 2, out: "Attempt 0", cap: "The body runs with n holding 0.",
            why: "Counting from 0 is normal in code. You will see it again with lists." },
          { ln: 1, set: { n: 1 }, cap: "Second pass: n holds 1.",
            why: "The loop took the next number from range(3)." },
          { ln: 2, out: "Attempt 1", cap: "The body runs again.",
            why: "Same line, new value." },
          { ln: 1, set: { n: 2 }, cap: "Third pass: n holds 2, the last number.",
            why: "range(3) never reaches 3 itself." },
          { ln: 2, out: "Attempt 2", cap: "The body runs a third and last time.",
            why: "Three passes in total: 0, 1 and 2." },
          { ln: 3, out: "Stopped after 2", cap: "After the loop, n still holds its last value.",
            why: "The loop variable is not erased when the loop ends." }
        ],
        turn: {
          task: "Print Host 1, Host 2 and Host 3.",
          code: ["for n in range(§0§):", '    print("Host", n)'],
          chips: ["1, 4", "3", "1, 3", "4"],
          blanks: [{ ok: ["1, 4", "1,4"], no: {
            "3": "range(3) counts 0, 1, 2. The task starts at 1 and ends at 3.",
            "1, 3": "range stops before its second number, so this counts 1 and 2 only.",
            "4": "range(4) counts 0, 1, 2, 3. The task should not print Host 0."
          } }],
          out: ["Host 1", "Host 2", "Host 3"], done: "range(1, 4) starts at 1 and stops before 4.",
          hints: ["With two numbers, range starts at the first one.", "It stops before the second number, so that one must be one more than 3.", "for n in range(1, 4):"]
        }
      }, {
        id: "u4.3", title: "Keep a running count", file: "tally.py", topic: "count in a loop",
        code: ["codes = [401, 200, 401]", "denied = 0", "for code in codes:", "    if code == 401:", "        denied = denied + 1", 'print("Denied:", denied)'],
        steps: [
          { ln: 1, set: { codes: [401, 200, 401] }, cap: "Three web status codes from a log.",
            why: "401 is the code a web server sends when a sign-in is refused. 200 means OK." },
          { ln: 2, set: { denied: 0 }, cap: "The count starts at 0, before the loop.",
            why: "Set a counter once, above the loop. Inside the loop it would go back to 0 on every pass." },
          { ln: 3, set: { code: 401 }, at: { codes: 0 }, cap: "First pass: code holds 401.",
            why: "The loop takes the first item." },
          { ln: 4, ask: "401 == 401", is: true, at: { codes: 0 }, cap: "401 == 401 is True.",
            why: "An if inside a loop is indented once. Its own body is indented twice." },
          { ln: 5, set: { denied: 1 }, at: { codes: 0 }, cap: "0 + 1 = 1. One refused sign-in so far.",
            why: "This line only runs on passes where the test was True." },
          { ln: 3, set: { code: 200 }, at: { codes: 1 }, cap: "Second pass: code holds 200.",
            why: "The loop takes the next item." },
          { ln: 4, ask: "200 == 401", is: false, at: { codes: 1 }, cap: "200 == 401 is False, so the count stays at 1.",
            why: "The line under the if is skipped on this pass." },
          { ln: 3, set: { code: 401 }, at: { codes: 2 }, cap: "Third pass: code holds 401 again.",
            why: "The last item." },
          { ln: 4, ask: "401 == 401", is: true, at: { codes: 2 }, cap: "True again.",
            why: "The same test, asked about a different item." },
          { ln: 5, set: { denied: 2 }, at: { codes: 2 }, cap: "1 + 1 = 2.",
            why: "The counter keeps its value from one pass to the next." },
          { ln: 6, out: "Denied: 2", cap: "The loop is over. Two sign-ins were refused.",
            why: "This is the heart of most log scripts: loop, test, count." }
        ],
        turn: {
          task: "Add up the bytes of all three transfers and print the total.",
          code: ["sizes = [120, 300, 80]", "total = 0", "for size in sizes:", "    total = total + §0§", "print(total)"],
          chips: ["size", "sizes", "1", "total"],
          blanks: [{ ok: ["size"], no: {
            "sizes": "sizes is the whole list. Python can't add a list to a number, so it stops with a TypeError.",
            "1": "Adding 1 counts the transfers and gives 3. The task asks for the bytes added up.",
            "total": "That doubles total on each pass. It starts at 0, and 0 doubled is still 0."
          } }],
          out: ["500"], done: "120 + 300 + 80 = 500, added one pass at a time.",
          hints: ["On each pass, add the item the loop is on.", "The loop puts each item in the variable named after the word for.", "total = total + size"]
        }
      }, {
        id: "u4.4", title: "Loop until something changes", file: "while.py", topic: "while",
        code: ["tries = 0", "while tries < 2:", "    tries = tries + 1", '    print("Attempt", tries)', 'print("Locked out")'],
        steps: [
          { ln: 1, set: { tries: 0 }, cap: "tries holds 0.",
            why: "No login attempts yet." },
          { ln: 2, ask: "0 < 2", is: true, cap: "0 < 2 is True, so the body runs.",
            why: "while repeats its body for as long as the test stays True." },
          { ln: 3, set: { tries: 1 }, cap: "0 + 1 = 1.",
            why: "Something inside the loop must change the value being tested, or the loop never ends." },
          { ln: 4, out: "Attempt 1", cap: "It prints the new count.",
            why: "The body has two lines. Both are indented." },
          { ln: 2, ask: "1 < 2", is: true, cap: "Back at the top. 1 < 2 is still True.",
            why: "The test is asked again before every pass." },
          { ln: 3, set: { tries: 2 }, cap: "1 + 1 = 2.",
            why: "tries goes up by one on every pass." },
          { ln: 4, out: "Attempt 2", cap: "The second attempt.",
            why: "Same two lines, second time." },
          { ln: 2, ask: "2 < 2", is: false, cap: "2 < 2 is False, so the loop stops.",
            why: "2 is equal to 2, not less than it." },
          { ln: 5, out: "Locked out", cap: "The code carries on below the loop.",
            why: "Use for when you have a list of items. Use while when you wait for a test to turn False." }
        ],
        turn: {
          task: "Count down on the screen: 3, 2, 1.",
          code: ["n = 3", "while n §0§ 1:", "    print(n)", "    n = n §1§ 1"],
          chips: [">=", "<=", "-", "+"],
          blanks: [{ ok: [">="], no: {
            "<=": "3 <= 1 is False right away, so the loop never runs and nothing prints.",
            "-": "This spot needs a comparison sign.",
            "+": "This spot needs a comparison sign."
          } }, { ok: ["-"], no: {
            "+": "n would grow: 3, 4, 5... It never drops below 1, so the loop never ends. That is an infinite loop.",
            ">=": "This spot needs a math sign that makes n smaller.",
            "<=": "This spot needs a math sign that makes n smaller."
          } }],
          out: ["3", "2", "1"], done: "n went 3, 2, 1 and the loop stopped when n reached 0.",
          hints: ["Keep going while n is 1 or more, and make n smaller on each pass.", "First blank: greater than or equal to. Second blank: minus.", "while n >= 1: and then n = n - 1"]
        }
      }, {
        id: "u4.5", title: "Stop at the first match", file: "break.py", topic: "break",
        code: ['ips = ["10.0.0.5", "203.0.113.7", "10.0.0.9"]', "for ip in ips:", '    if not ip.startswith("10."):', '        print("Outside:", ip)', "        break", '    print("Inside:", ip)', 'print("Search over")'],
        steps: [
          { ln: 1, set: { ips: ["10.0.0.5", "203.0.113.7", "10.0.0.9"] }, cap: "Three IP addresses from a log.",
            why: "On this network, inside addresses start with 10. Anything else came from outside." },
          { ln: 2, set: { ip: "10.0.0.5" }, at: { ips: 0 }, cap: "First pass: ip holds 10.0.0.5.",
            why: "The loop takes the first address." },
          { ln: 3, ask: 'not "10.0.0.5".startswith("10.")', is: false, at: { ips: 0 }, cap: "It does start with 10. so the test is False.",
            why: ".startswith() is True when the text begins with what is in the brackets. not flips the answer." },
          { ln: 6, out: "Inside: 10.0.0.5", at: { ips: 0 }, cap: "The if block was skipped. This line is part of the loop.",
            why: "It is indented once, so it belongs to the loop but not to the if." },
          { ln: 2, set: { ip: "203.0.113.7" }, at: { ips: 1 }, cap: "Second pass: ip holds 203.0.113.7.",
            why: "The loop takes the next address." },
          { ln: 3, ask: 'not "203.0.113.7".startswith("10.")', is: true, at: { ips: 1 }, cap: "It does not start with 10. so the test is True.",
            why: "This is the outside address we are looking for." },
          { ln: [4, 5], out: "Outside: 203.0.113.7", at: { ips: 1 }, cap: "It prints the address, then break ends the loop at once.",
            why: "break jumps out of the loop. The rest of the body and the rest of the list are skipped." },
          { ln: 7, out: "Search over", cap: "The third address was never looked at.",
            why: "Stopping at the first match saves time on a long log." }
        ],
        turn: {
          task: "Stop the loop at the first port above 1024, so only 80 and 443 print.",
          code: ["for port in [80, 443, 8080, 22]:", "    if port > 1024:", "        §0§", "    print(port)"],
          chips: ["break", "continue", "stop", "return"],
          blanks: [{ ok: ["break"], no: {
            "continue": "continue skips to the next item but keeps looping, so 22 would still print.",
            "stop": "stop is not a Python word. Python looks for a variable with that name and stops with a NameError.",
            "return": "return only works inside a function. Here Python stops with a SyntaxError."
          } }],
          out: ["80", "443"], done: "break ended the loop at 8080, so 22 was never reached.",
          hints: ["You want to leave the loop completely.", "The word means to snap out of something.", "break"]
        }
      }]
    }, {
      id: "u5", name: "Lists and dictionaries",
      labs: [{
        id: "u5.1", title: "Pick an item by position", file: "index.py", topic: "list[0]",
        code: ['hosts = ["web01", "db02", "mail03"]', "print(hosts[0])", "print(hosts[2])", "print(hosts[-1])", "print(len(hosts))"],
        steps: [
          { ln: 1, set: { hosts: ["web01", "db02", "mail03"] }, cap: "hosts holds a list of three names.",
            why: "The number under each box is its position, called the index." },
          { ln: 2, out: "web01", at: { hosts: 0 }, cap: "hosts[0] is the first item. Positions start at 0.",
            why: "The number in square brackets says which position you want. Counting starts at 0, not 1." },
          { ln: 3, out: "mail03", at: { hosts: 2 }, cap: "hosts[2] is the third item.",
            why: "Position 2 is the third box: 0, 1, 2." },
          { ln: 4, out: "mail03", at: { hosts: 2 }, cap: "-1 means the last item, however long the list is.",
            why: "Negative positions count from the end. Handy for the newest line of a log." },
          { ln: 5, out: "3", cap: "len() counts the items: 3.",
            why: "The last position is always len minus 1. Here that is 2." }
        ],
        turn: {
          task: "Print the second host in the list.",
          code: ['hosts = ["web01", "db02", "mail03"]', "print(hosts[§0§])"],
          chips: ["1", "2", '"db02"', "0"],
          blanks: [{ ok: ["1", "-2"], no: {
            "2": "Counting starts at 0, so [2] is the third item, mail03.",
            '"db02"': "The brackets need a position number, not the item itself. Python stops with a TypeError.",
            "0": "[0] is the first item, web01."
          } }],
          out: ["db02"], done: "Positions go 0, 1, 2, so the second item is at [1].",
          hints: ["Count the positions starting from 0.", "First is 0, so second is...", "print(hosts[1])"]
        }
      }, {
        id: "u5.2", title: "Add, change and remove", file: "edit_list.py", topic: "append, remove",
        code: ['blocked = ["10.0.0.5"]', 'blocked.append("10.0.0.9")', 'blocked[0] = "10.0.0.6"', 'blocked.remove("10.0.0.9")', "print(blocked)"],
        steps: [
          { ln: 1, set: { blocked: ["10.0.0.5"] }, cap: "blocked holds a list with one address.",
            why: "A block list that will change as we work." },
          { ln: 2, set: { blocked: ["10.0.0.5", "10.0.0.9"] }, cap: ".append() adds an item at the end.",
            why: "append is a method of lists. The list itself grows. No = sign is needed." },
          { ln: 3, set: { blocked: ["10.0.0.6", "10.0.0.9"] }, cap: "Position 0 gets a new value.",
            why: "A position in brackets on the left of = replaces that one item." },
          { ln: 4, set: { blocked: ["10.0.0.6"] }, cap: ".remove() takes out the first item that matches.",
            why: "The list is one item shorter. If nothing matched, Python would stop with a ValueError." },
          { ln: 5, out: "['10.0.0.6']", cap: "Printing a list shows its brackets and quotes.",
            why: "Python prints text items in single quotes. They mean the same as double quotes." }
        ],
        turn: {
          task: "Add port 8443 to the end of the list.",
          code: ["ports = [80, 443]", "ports.§0§(8443)", "print(ports)"],
          chips: ["append", "add", "remove", "insert"],
          blanks: [{ ok: ["append"], no: {
            "add": "Lists have no .add(). Python stops with an AttributeError.",
            "remove": ".remove() takes an item out. 8443 is not in the list yet, so Python stops with a ValueError.",
            "insert": ".insert() needs two things: a position and the item. With only one, Python stops with a TypeError."
          } }],
          out: ["[80, 443, 8443]"], done: ".append() put 8443 at the end of the list.",
          hints: ["You saw this method in Watch it run.", "It starts with the letter a and means: attach to the end.", "ports.append(8443)"]
        }
      }, {
        id: "u5.3", title: "Is it in the list?", file: "in.py", topic: "in",
        code: ["allowed = [22, 80, 443]", "port = 3389", "if port in allowed:", '    print("OK")', "else:", '    print("Not allowed:", port)', "print(80 in allowed)"],
        steps: [
          { ln: 1, set: { allowed: [22, 80, 443] }, cap: "The ports this server may use.",
            why: "A list used as an allow list." },
          { ln: 2, set: { port: 3389 }, cap: "port holds 3389.",
            why: "The port a new connection is asking for." },
          { ln: 3, ask: "3389 in [22, 80, 443]", is: false, cap: "3389 is not one of the three items, so the test is False.",
            why: "in looks through every item for you. No loop needed." },
          { ln: 6, out: "Not allowed: 3389", cap: "The test was False, so the else line runs.",
            why: "Checking a value against a known-good list is a daily job in security work." },
          { ln: 7, out: "True", ask: "80 in [22, 80, 443]", is: true, at: { allowed: 1 }, cap: "80 is in the list, at position 1, so this is True.",
            why: "in gives True or False, like any other test." }
        ],
        turn: {
          task: "Print Known only when the user is on the staff list.",
          code: ['staff = ["ana", "raj"]', 'user = "raj"', "if user §0§ staff:", '    print("Known")'],
          chips: ["in", "==", "not in", "is"],
          blanks: [{ ok: ["in"], no: {
            "==": "== compares user with the whole list. One name is never equal to a list, so nothing prints.",
            "not in": "not in is True when the user is missing. raj is on the list, so nothing prints.",
            "is": "is asks whether two names point at the very same thing. A name is not the list, so nothing prints."
          } }],
          out: ["Known"], done: "raj is one of the items, so in gave True.",
          hints: ["You are asking whether the list holds this name.", "It is a two-letter word.", "if user in staff:"]
        }
      }, {
        id: "u5.4", title: "Look things up by name", file: "dict.py", topic: "dictionary",
        code: ['owner = {"web01": "ana", "db02": "raj"}', 'print(owner["db02"])', 'owner["mail03"] = "kim"', 'owner["web01"] = "lee"', "print(len(owner))"],
        steps: [
          { ln: 1, set: { owner: { web01: "ana", db02: "raj" } }, cap: "owner is a dictionary: each key points to a value.",
            why: "Curly braces make a dictionary. Each pair is written key: value. Here a host is the key and its owner is the value." },
          { ln: 2, out: "raj", at: { owner: "db02" }, cap: 'owner["db02"] gives the value stored under that key.',
            why: "A list finds items by position. A dictionary finds them by key." },
          { ln: 3, set: { owner: { web01: "ana", db02: "raj", mail03: "kim" } }, cap: "A key that is not there yet adds a new pair.",
            why: "Storing under a new key makes the dictionary one pair longer." },
          { ln: 4, set: { owner: { web01: "lee", db02: "raj", mail03: "kim" } }, cap: "A key that is already there gets a new value.",
            why: "Each key appears once. Storing under it again replaces the old value." },
          { ln: 5, out: "3", cap: "len() counts the pairs: 3.",
            why: "Three keys, each with one value." }
        ],
        turn: {
          task: "Print the port number of the ssh service.",
          code: ['ports = {"ssh": 22, "https": 443}', "print(ports[§0§])"],
          chips: ['"ssh"', "ssh", "0", "22"],
          blanks: [{ ok: ['"ssh"'], no: {
            "ssh": "Without quotes, Python looks for a variable named ssh. There isn't one, so it stops with a NameError.",
            "0": "A dictionary has no positions. Python looks for a key 0, finds none and stops with a KeyError.",
            "22": "22 is the value. You look things up by the key, so Python stops with a KeyError."
          } }],
          out: ["22"], done: 'The key "ssh" points to the value 22.',
          hints: ["You look up a value by its key.", "The key is text, so it needs quotes.", 'print(ports["ssh"])']
        }
      }, {
        id: "u5.5", title: "Count things with a dictionary", file: "counts.py", topic: "counting",
        code: ['users = ["ana", "raj", "ana"]', "fails = {}", "for user in users:", "    fails[user] = fails.get(user, 0) + 1", "print(fails)"],
        steps: [
          { ln: 1, set: { users: ["ana", "raj", "ana"] }, cap: "One name for every failed login in a log.",
            why: "ana is in the list twice." },
          { ln: 2, set: { fails: {} }, cap: "fails starts as an empty dictionary.",
            why: "Empty braces make a dictionary with no pairs yet." },
          { ln: 3, set: { user: "ana" }, at: { users: 0 }, cap: "First pass: user holds ana.",
            why: "The loop takes the first name." },
          { ln: 4, set: { fails: { ana: 1 } }, at: { users: 0 }, cap: "No ana key yet, so .get() gives 0. 0 + 1 = 1.",
            why: ".get(key, 0) reads the value under a key, or gives 0 when the key is not there yet." },
          { ln: 3, set: { user: "raj" }, at: { users: 1 }, cap: "Second pass: user holds raj.",
            why: "The loop takes the next name." },
          { ln: 4, set: { fails: { ana: 1, raj: 1 } }, at: { users: 1 }, cap: "raj is new too, so he starts at 1.",
            why: "The same line works for every name, new or seen before." },
          { ln: 3, set: { user: "ana" }, at: { users: 2 }, cap: "Third pass: ana again.",
            why: "The last name in the list." },
          { ln: 4, set: { fails: { ana: 2, raj: 1 } }, at: { users: 2 }, cap: "ana is already there with 1. 1 + 1 = 2.",
            why: "This time .get() found the key and gave back its value." },
          { ln: 5, out: "{'ana': 2, 'raj': 1}", cap: "One pair per user: the name and how many times it failed.",
            why: "Counting per user or per IP address like this is how you spot password guessing." }
        ],
        turn: {
          task: "Print how many times ana failed to log in.",
          code: ['fails = {"ana": 2, "raj": 1}', "print(§0§)"],
          chips: ['fails["ana"]', "fails[0]", "fails.ana", 'fails("ana")'],
          blanks: [{ ok: ['fails["ana"]', 'fails.get("ana")'], no: {
            "fails[0]": "A dictionary has no position 0. Python looks for a key 0 and stops with a KeyError.",
            "fails.ana": "Python does not read keys with a dot. It stops with an AttributeError.",
            'fails("ana")': "Round brackets call a function. A dictionary can't be called, so Python stops with a TypeError."
          } }],
          out: ["2"], done: 'The key "ana" points to 2.',
          hints: ["Look the value up by its key.", "The dictionary's name, then the key in square brackets.", 'print(fails["ana"])']
        }
      }]
    }]
  };
})();
