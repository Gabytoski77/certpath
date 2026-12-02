/* MyNextCert Code Lab: Python (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time Code Lab opens. Plain data only: nothing here is run as code.

   A lab has two parts.
   "Watch it run": code (the lines) + steps. Each step says which line just ran (ln, counted from 1), what it stored
   (set: name -> value; a string shows in quotes, a list shows as a row of boxes), what it printed (out), one short
   caption (cap) and one plain sentence about the line (why).
   "Your turn": code with blanks written as §0§, §1§..., the chips to pick from, and per blank: ok (the right answers;
   at least one must be a chip, so the lab can be done without typing) and no (why a wrong chip is wrong).
   hints are always three: a nudge, a bigger nudge, the answer. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  L.python = {
    id: "python", name: "Python", tag: "Py",
    blurb: "Reads close to plain English. Good for scripts and log work.",
    soon: ["Numbers and text", "If, elif, else", "Loops", "Lists and dictionaries", "Functions", "Reading files and logs", "Project: failed-login report"],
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
    }]
  };
})();
