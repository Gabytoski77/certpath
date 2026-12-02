/* MyNextCert Code Lab: Git & GitHub (our own content, not a third-party library).
   Loaded by vendor/codelab.js the first time Git is opened in Code Lab. Plain data only: nothing here is run as code.

   Same lab format as vendor/codelab-bash.js, plus a repo (engine v5): lab.repo is how the repo starts, and a step's
   git says what changed (commits, branch labels, HEAD, staged / changed / new / conflicted files, GitHub's copy).
   setup (lab and turn) is used only by the test: the hidden commands that build the lab's start.
   The lessons work in /home/ana/notes, as Ana, with GitHub at github.com/ana/notes. Commit IDs are real:
   tests/codelab_git_trace.py runs every lab in real Git with fixed names and dates and compares each step. */
(function () {
  "use strict";
  var L = window.CODELAB_LANGS = window.CODELAB_LANGS || {};
  var A = "517cb8a", CA = [A, "Add hosts"];
  var HOSTS = ["web01", "db01"];
  var PASS = ["db01 admin Summer2026!"];
  /* the usual start: one commit holding hosts.txt */
  var REPO = ["git init -q", "printf 'web01\\ndb01\\n' > hosts.txt", "git add hosts.txt", 'git commit -qm "Add hosts"'];
  var GH0 = { c: [CA], b: { main: A } };
  var CLONED = { c: [CA], b: { main: A }, o: { main: A }, gh: GH0 };
  var DIFF = ["diff --git a/hosts.txt b/hosts.txt", "index bc68eb8..687973a 100644", "--- a/hosts.txt", "+++ b/hosts.txt", "@@ -1,2 +1,3 @@", " web01", " db01", "+app01"];
  var KIM = "8314e65", CK = [KIM, "Add db02", A];
  var FETCHED = ["From https://github.com/ana/notes", "   517cb8a..8314e65  main       -> origin/main"];
  var PULLED = FETCHED.concat(["Updating 517cb8a..8314e65", "Fast-forward", " hosts.txt | 1 +", " 1 file changed, 1 insertion(+)"]);
  var BEHIND = { c: [CA], b: { main: A }, o: { main: A }, gh: { c: [CA, CK], b: { main: KIM } } };
  var WEB = "7ab8c38", CW = [WEB, "Add web02", A];
  L.git = {
    id: "git", name: "Git & GitHub", tag: "git",
    blurb: "Save points, branches and pull requests. How teams share code.",
    kw: "git|cd|echo|cat|ls|printf|init|status|add|commit|log|diff|restore|switch|branch|merge|clone|push|pull|fetch|rm|revert",
    plain: true, strict: true,
    soon: [],
    units: [{
      id: "g1", name: "Save points",
      labs: [{
        id: "g1.1", title: "Start a repo", file: "~/notes", topic: "git init",
        files: { "hosts.txt": HOSTS },
        code: ["ls -a", "git init", "ls -a", "git status -s"],
        steps: [
          { ln: 1, out: ".  ..  hosts.txt", cap: "The folder holds one file: hosts.txt.",
            why: "There is no .git folder yet, so Git isn't keeping any history here." },
          { ln: 2, out: "Initialized empty Git repository in /home/ana/notes/.git/", git: { h: "main", nw: ["hosts.txt"] },
            cap: "git init turns this folder into a repo.",
            why: "A repo (repository) is a folder whose history Git keeps. It starts with no commits, on a branch called main." },
          { ln: 3, out: ".  ..  .git  hosts.txt", cap: "The history lives in a hidden .git folder.",
            why: "Delete .git and the history is gone. A .git folder left on a web server leaks the code, and attackers look for it." },
          { ln: 4, out: "?? hosts.txt", cap: "?? means Git sees hosts.txt but isn't tracking it yet.",
            why: "status shows what changed since the last commit. -s makes it short: one line per file." }
        ],
        turn: {
          task: "Turn the folder into a Git repo.",
          code: ["git §0§"],
          chips: ["init", "start", "new", "status"],
          blanks: [{ ok: ["init"], no: {
            "start": "Git has no start command. It stops: 'start' is not a git command.",
            "new": "Git has no new command. It stops: 'new' is not a git command.",
            "status": "status only reports, and there's no repo here yet. It stops: not a git repository."
          } }],
          out: ["Initialized empty Git repository in /home/ana/notes/.git/"], done: "git init made the hidden .git folder. Now Git can keep this folder's history.",
          hints: ["The command sets up a brand-new repo.", "It is short for initialize.", "git init"]
        }
      }, {
        id: "g1.2", title: "Stage a file", file: "~/notes", topic: "git add",
        files: { "hosts.txt": HOSTS }, setup: ["git init -q"],
        repo: { h: "main", nw: ["hosts.txt"] },
        code: ["git status -s", "git add hosts.txt", "git status -s"],
        steps: [
          { ln: 1, out: "?? hosts.txt", cap: "hosts.txt is new: Git isn't tracking it yet.",
            why: "Git saves only what you tell it to. Picking what goes in the next save is called staging." },
          { ln: 2, git: { nw: [], sg: ["hosts.txt"] }, cap: "git add puts hosts.txt in the staging area.",
            why: "Staged means: this goes in the next commit. Nothing is saved in the history yet." },
          { ln: 3, out: "A  hosts.txt", cap: "A means added: staged as a new file.",
            why: "The left column is the staged side. Staging lets you choose exactly what each save holds." }
        ],
        turn: {
          task: "Stage hosts.txt, then check.",
          code: ["git add §0§", "git status -s"],
          chips: ["hosts.txt", "host.txt", "commit", "-m hosts.txt"],
          blanks: [{ ok: ["hosts.txt", ".", "-A", "--all"], no: {
            "host.txt": "There's no host.txt (the s is missing). add stops: did not match any files.",
            "commit": "add takes file names, and no file is called commit. It stops: did not match any files.",
            "-m hosts.txt": "-m goes with commit, not add. add stops: unknown switch."
          } }],
          out: ["A  hosts.txt"], done: "hosts.txt is staged. The next commit will save it.",
          hints: ["add needs the file's name.", "Copy the name exactly from the files panel.", "git add hosts.txt"]
        }
      }, {
        id: "g1.3", title: "Make a commit", file: "~/notes", topic: "git commit",
        files: { "hosts.txt": HOSTS }, setup: ["git init -q", "git add hosts.txt"],
        repo: { h: "main", sg: ["hosts.txt"] },
        code: ['git commit -m "Add hosts"', "git status", "git log --oneline"],
        steps: [
          { ln: 1, out: ["[main (root-commit) 517cb8a] Add hosts", " 1 file changed, 2 insertions(+)", " create mode 100644 hosts.txt"],
            git: { c: [CA], b: { main: A }, sg: [] }, cap: "A commit saves the staged files as a save point.",
            why: "-m is the message: say what changed. root-commit means the very first one. 517cb8a is its ID." },
          { ln: 2, out: ["On branch main", "nothing to commit, working tree clean"], cap: "Nothing left to save: the folder matches the commit.",
            why: "The working tree is the files in your folder. Clean means no changes since the last commit." },
          { ln: 3, out: "517cb8a (HEAD -> main) Add hosts", cap: "git log lists the commits, newest first.",
            why: "--oneline shows each as ID and message. HEAD -> main: you're on main, and this is its newest commit." }
        ],
        turn: {
          task: 'Save the staged file with the message "Add hosts".',
          code: ['git commit §0§ "Add hosts"'],
          chips: ["-m", "--msg", "-s", "-a"],
          blanks: [{ ok: ["-m", "--message"], no: {
            "--msg": "commit has no --msg option. It stops: unknown option.",
            "-s": "-s adds a sign-off line, not a message. Git reads \"Add hosts\" as a file name and stops with an error.",
            "-a": "-a stages changed files, but doesn't take a message. Git reads \"Add hosts\" as a file name and stops with an error."
          } }],
          out: ["[main (root-commit) 517cb8a] Add hosts", " 1 file changed, 2 insertions(+)", " create mode 100644 hosts.txt"],
          done: "That commit is your first save point. Every commit gets its own ID.",
          hints: ["The option for a message is one letter.", "m is for message.", 'git commit -m "Add hosts"']
        }
      }, {
        id: "g1.4", title: "Change, stage, commit", file: "~/notes", topic: "the cycle",
        files: { "hosts.txt": HOSTS }, setup: REPO,
        repo: { c: [CA], b: { main: A } },
        code: ["echo app01 >> hosts.txt", "git status -s", "git add hosts.txt", 'git commit -m "Add app01"', "git log --oneline"],
        steps: [
          { ln: 1, put: { "hosts.txt": ["web01", "db01", "app01"] }, git: { ch: ["hosts.txt"] }, cap: "Add a server to hosts.txt.",
            why: ">> adds a line to the end of the file. Now the file is different from the last commit." },
          { ln: 2, out: " M hosts.txt", cap: "M on the right: changed, but not staged yet.",
            why: "The change is only in your folder. A commit right now wouldn't include it." },
          { ln: 3, git: { ch: [], sg: ["hosts.txt"] }, cap: "Stage the change.",
            why: "Now status would show the M on the left: staged." },
          { ln: 4, out: ["[main 60e81cd] Add app01", " 1 file changed, 1 insertion(+)"], git: { c: [["60e81cd", "Add app01", A]], b: { main: "60e81cd" }, sg: [] },
            cap: "A second commit, on top of the first.",
            why: "Each commit points back to the one before it. That chain is the history." },
          { ln: 5, out: ["60e81cd (HEAD -> main) Add app01", "517cb8a Add hosts"], cap: "Two save points, newest first.",
            why: "Change, add, commit: you'll do this all day." }
        ],
        turn: {
          task: "Stage the change, so the commit saves it.",
          code: ["echo app01 >> hosts.txt", "git §0§ hosts.txt", 'git commit -m "Add app01"'],
          chips: ["add", "save", "push", "status"],
          blanks: [{ ok: ["add", "stage"], no: {
            "save": "Git has no save command: 'save' is not a git command. Saving is add, then commit.",
            "push": "push sends commits to GitHub, and this repo isn't linked to one yet. It stops with an error.",
            "status": "status only reports. Nothing gets staged, so the commit has nothing to save and stops."
          } }],
          out: ["[main 60e81cd] Add app01", " 1 file changed, 1 insertion(+)"], done: "add, then commit. (git stage also works: it's another name for add.)",
          hints: ["The change has to be staged first.", "The command that stages a file.", "git add hosts.txt"]
        }
      }, {
        id: "g1.5", title: "Stage everything at once", file: "~/notes", topic: "git add .",
        files: { "hosts.txt": ["web01", "db01", "app01"], "patch.txt": ["Patch every 2nd Tuesday"] },
        setup: REPO.concat(["echo app01 >> hosts.txt"]),
        repo: { c: [CA], b: { main: A }, ch: ["hosts.txt"], nw: ["patch.txt"] },
        code: ["git status -s", "git add .", "git status -s", 'git commit -m "Add app01, patch"'],
        steps: [
          { ln: 1, out: [" M hosts.txt", "?? patch.txt"], cap: "One changed file and one new file.",
            why: "M on the right: changed, not staged. ??: new, not tracked yet." },
          { ln: 2, git: { ch: [], nw: [], sg: ["hosts.txt", "patch.txt"] }, cap: "git add . stages everything in this folder.",
            why: "The dot means this folder. It's handy, but check status first, so nothing secret gets staged by mistake." },
          { ln: 3, out: ["M  hosts.txt", "A  patch.txt"], cap: "Both are staged now.",
            why: "M on the left: a staged change. A: a staged new file." },
          { ln: 4, out: ["[main baf132b] Add app01, patch", " 2 files changed, 2 insertions(+)", " create mode 100644 patch.txt"],
            git: { c: [["baf132b", "Add app01, patch", A]], b: { main: "baf132b" }, sg: [] }, cap: "One commit saves both files.",
            why: "Changes that belong together go in one commit, with a message that covers them." }
        ],
        turn: {
          task: "Stage every change in this folder, then check.",
          code: ["git add §0§", "git status -s"],
          chips: [".", "all", "..", "-a"],
          blanks: [{ ok: [".", "-A", "--all"], no: {
            "all": "add looks for a file named all. It stops: did not match any files.",
            "..": ".. is the folder above the repo. add stops: outside repository.",
            "-a": "add has no -a (that one belongs to commit). It stops: unknown switch."
          } }],
          out: ["M  hosts.txt", "A  patch.txt"], done: "The dot staged both files. Read status before every commit.",
          hints: ["One character means this folder.", "It's the same character as in cd . or ls .", "git add ."]
        }
      }]
    }, {
      id: "g2", name: "See and undo changes",
      labs: [{
        id: "g2.1", title: "See what changed", file: "~/notes", topic: "git diff",
        files: { "hosts.txt": ["web01", "db01", "app01"] }, setup: REPO.concat(["echo app01 >> hosts.txt"]),
        repo: { c: [CA], b: { main: A }, ch: ["hosts.txt"] },
        code: ["git status -s", "git diff"],
        steps: [
          { ln: 1, out: " M hosts.txt", cap: "status says hosts.txt changed, but not how.",
            why: "To see the lines that changed, ask for a diff (difference)." },
          { ln: 2, out: DIFF, cap: "git diff shows the change line by line.",
            why: "+ marks a line that was added, - one that was removed. Lines that start with a space didn't change." }
        ],
        turn: {
          task: "Show the lines you changed but haven't staged.",
          code: ["git §0§"],
          chips: ["diff", "log", "show", "status"],
          blanks: [{ ok: ["diff"], no: {
            "log": "log lists commits. Your change isn't in a commit yet.",
            "show": "show shows the last commit, not your new change.",
            "status": "status names the changed file, but not the lines."
          } }],
          out: DIFF, done: "git diff is worth a look before you stage anything.",
          hints: ["You want the difference.", "The command is short for difference.", "git diff"]
        }
      }, {
        id: "g2.2", title: "Check what you'll save", file: "~/notes", topic: "git diff --staged",
        files: { "hosts.txt": ["web01", "db01", "app01"] }, setup: REPO.concat(["echo app01 >> hosts.txt", "git add hosts.txt"]),
        repo: { c: [CA], b: { main: A }, sg: ["hosts.txt"] },
        code: ["git diff", "git diff --staged"],
        steps: [
          { ln: 1, out: [], cap: "Plain git diff prints nothing now.",
            why: "It compares your folder with the staging area. The change is staged, so they match." },
          { ln: 2, out: DIFF, cap: "--staged shows what the next commit will save.",
            why: "It compares the staging area with the last commit. Check it before every commit." }
        ],
        turn: {
          task: "Show the changes the next commit will save.",
          code: ["git diff §0§"],
          chips: ["--staged", "--saved", "--last", "--cached"],
          blanks: [{ ok: ["--staged", "--cached"], no: {
            "--saved": "diff has no --saved option, so it stops with an error.",
            "--last": "diff has no --last option, so it stops with an error."
          } }],
          out: DIFF, done: "--staged (or --cached, its other name) shows exactly what the next commit holds.",
          hints: ["Plain git diff shows nothing: the change is staged.", "The option is the word for what the change is now.", "git diff --staged"]
        }
      }, {
        id: "g2.3", title: "Undo a mistake", file: "~/notes", topic: "git restore",
        files: { "hosts.txt": ["oops"] }, setup: REPO.concat(["echo oops > hosts.txt"]),
        repo: { c: [CA], b: { main: A }, ch: ["hosts.txt"] },
        code: ["cat hosts.txt", "git restore hosts.txt", "cat hosts.txt", "git status"],
        steps: [
          { ln: 1, out: "oops", cap: "hosts.txt was overwritten by mistake.",
            why: "> replaced the whole file. The servers are gone from your folder, but they're still in the last commit." },
          { ln: 2, put: { "hosts.txt": HOSTS }, git: { ch: [] }, cap: "git restore puts back the file as the last commit has it.",
            why: "Careful: restore throws your unsaved change away for good. Git never saved it, so it can't bring it back." },
          { ln: 3, out: HOSTS, cap: "The servers are back.",
            why: "restore only works for files Git has saved before." },
          { ln: 4, out: ["On branch main", "nothing to commit, working tree clean"], cap: "Nothing has changed since the last commit now.",
            why: "Use restore when an edit went wrong and you want the saved version back." }
        ],
        turn: {
          task: "Throw away the mistake in hosts.txt.",
          code: ["git §0§ hosts.txt", "cat hosts.txt"],
          chips: ["restore", "reset", "undo", "rm"],
          blanks: [{ ok: ["restore"], no: {
            "reset": "reset hosts.txt only takes the file out of staging. The file still says oops.",
            "undo": "Git has no undo command: 'undo' is not a git command.",
            "rm": "git rm deletes the file from the repo. Here Git refuses, because the file has unsaved changes."
          } }],
          out: HOSTS, done: "restore brought back the saved version of hosts.txt.",
          hints: ["You want the saved version back.", "The command's name means to put back.", "git restore hosts.txt"]
        }
      }, {
        id: "g2.4", title: "Unstage a secret", file: "~/notes", topic: "restore --staged",
        files: { "hosts.txt": HOSTS, "pass.txt": PASS }, setup: ["git init -q", "git add hosts.txt", 'git commit -qm "Add hosts"', "git add ."],
        repo: { c: [CA], b: { main: A }, sg: ["pass.txt"] },
        code: ["git status -s", "git restore --staged pass.txt", "git status -s"],
        steps: [
          { ln: 1, out: "A  pass.txt", cap: "git add . staged a password file by mistake.",
            why: "Commit it and the password stays in the history for good: anyone with a copy of the repo can read it." },
          { ln: 2, git: { sg: [], nw: ["pass.txt"] }, cap: "restore --staged takes it back out of staging.",
            why: "The file stays in your folder. It just won't go in the next commit." },
          { ln: 3, out: "?? pass.txt", cap: "Untracked again: nothing secret gets saved.",
            why: "Next lab: tell Git to skip files like this one for good." }
        ],
        turn: {
          task: "Take pass.txt out of staging, but keep the file.",
          code: ["git restore §0§ pass.txt", "git status -s"],
          chips: ["--staged", "--worktree", "--hard", "rm"],
          blanks: [{ ok: ["--staged", "-S"], no: {
            "--worktree": "--worktree changes the file in your folder, not staging. pass.txt stays staged.",
            "--hard": "restore has no --hard (that's a reset option). It stops: unknown option.",
            "rm": "restore looks for a file named rm. It stops: did not match any file."
          } }],
          out: ["?? pass.txt"], done: "pass.txt is out of staging and still in your folder.",
          hints: ["The same command as undoing a change, with one option.", "The option names where the file is now.", "git restore --staged pass.txt"]
        }
      }, {
        id: "g2.5", title: "Ignore files for good", file: "~/notes", topic: ".gitignore",
        files: { "hosts.txt": HOSTS, "pass.txt": PASS, "web.key": ["demo key, not a real one"] }, setup: REPO,
        repo: { c: [CA], b: { main: A }, nw: ["pass.txt", "web.key"] },
        code: ["git status -s", 'echo "pass.txt" > .gitignore', 'echo "*.key" >> .gitignore', "git status -s"],
        steps: [
          { ln: 1, out: ["?? pass.txt", "?? web.key"], cap: "Two secrets sit in the folder.",
            why: "One git add . and both would be staged. A file named .gitignore tells Git to skip them." },
          { ln: 2, put: { ".gitignore": ["pass.txt"] }, git: { nw: [".gitignore", "web.key"] }, cap: "Skip pass.txt by its name.",
            why: "Each line in .gitignore is a name or a pattern that Git acts like it can't see." },
          { ln: 3, put: { ".gitignore": ["pass.txt", "*.key"] }, git: { nw: [".gitignore"] }, cap: "*.key skips every file whose name ends in .key.",
            why: "* matches any name. Private keys and passwords never belong in a repo." },
          { ln: 4, out: "?? .gitignore", cap: "Only .gitignore is left to commit.",
            why: "Commit .gitignore itself, so the whole team skips the same files." }
        ],
        turn: {
          task: "Make Git skip every file whose name ends in .key.",
          code: ['echo "§0§" >> .gitignore', "git status -s"],
          chips: ["*.key", ".key", "key", "*.txt"],
          blanks: [{ ok: ["*.key"], no: {
            ".key": "That skips only a file named exactly .key. web.key still shows.",
            "key": "That skips only a file named exactly key. web.key still shows.",
            "*.txt": "That skips pass.txt, but not web.key."
          } }],
          out: ["?? .gitignore", "?? pass.txt"], done: "*.key matched web.key. Add pass.txt too, then commit .gitignore.",
          hints: ["You need a pattern, not one name.", "* stands for any name.", "*.key"]
        }
      }]
    }, {
      id: "g3", name: "Branches",
      labs: [{
        id: "g3.1", title: "Make a branch", file: "~/notes", topic: "git branch",
        files: { "hosts.txt": HOSTS }, setup: REPO,
        repo: { c: [CA], b: { main: A } },
        code: ["git branch", "git branch fix-db", "git branch"],
        steps: [
          { ln: 1, out: "* main", cap: "One branch, main. The * marks the one you're on.",
            why: "A branch is a label that points at a commit. main is the one Git made for you." },
          { ln: 2, git: { b: { "fix-db": A } }, cap: "git branch fix-db makes a new label.",
            why: "It points at the same commit as main. Nothing is copied, so it's instant." },
          { ln: 3, out: ["  fix-db", "* main"], cap: "Two branches. You're still on main.",
            why: "Making a branch doesn't move you onto it. That's the next lab." }
        ],
        turn: {
          task: "Make a branch called patch, then list the branches.",
          code: ["git branch §0§", "git branch"],
          chips: ["patch", "-d patch", "new patch", "switch patch"],
          blanks: [{ ok: ["patch"], no: {
            "-d patch": "-d deletes a branch, and there's no patch yet. It stops: not found.",
            "new patch": "That makes a branch named new, starting at a commit named patch. There's none: not a valid object name.",
            "switch patch": "That makes a branch named switch, starting at a commit named patch. There's none: not a valid object name."
          } }],
          out: ["* main", "  patch"], done: "A new branch: one more label on the same commit.",
          hints: ["git branch with a name makes a branch.", "Just the name, nothing else.", "git branch patch"]
        }
      }, {
        id: "g3.2", title: "Work on a branch", file: "~/notes", topic: "git switch",
        files: { "hosts.txt": HOSTS }, setup: REPO.concat(["git branch fix-db"]),
        repo: { c: [CA], b: { main: A, "fix-db": A } },
        code: ["git switch fix-db", "echo db02 >> hosts.txt", "git add hosts.txt", 'git commit -m "Add db02"', "git log --oneline"],
        steps: [
          { ln: 1, out: "Switched to branch 'fix-db'", git: { h: "fix-db" }, cap: "git switch moves you onto fix-db.",
            why: "HEAD is Git's \"you are here\" marker. It now points at fix-db, so new commits go there." },
          { ln: 2, put: { "hosts.txt": ["web01", "db01", "db02"] }, git: { ch: ["hosts.txt"] }, cap: "Change hosts.txt on the branch.",
            why: "Editing works the same on every branch. Only where the commit lands is different." },
          { ln: 3, git: { ch: [], sg: ["hosts.txt"] }, cap: "Stage it.",
            why: "Staging works the same on every branch too." },
          { ln: 4, out: ["[fix-db d38ede6] Add db02", " 1 file changed, 1 insertion(+)"], git: { c: [["d38ede6", "Add db02", A]], b: { "fix-db": "d38ede6" }, sg: [] },
            cap: "The commit moves fix-db forward. main stays put.",
            why: "Only the branch you're on moves. main still points at the first commit." },
          { ln: 5, out: ["d38ede6 (HEAD -> fix-db) Add db02", "517cb8a (main) Add hosts"], cap: "main is one commit behind fix-db.",
            why: "Work on a branch stays apart from main until you merge it. That keeps main safe while you work." }
        ],
        turn: {
          task: "Move onto the fix-db branch.",
          code: ["git §0§ fix-db"],
          chips: ["switch", "branch", "move", "checkout"],
          blanks: [{ ok: ["switch", "checkout"], no: {
            "branch": "That tries to make fix-db again. It stops: already exists.",
            "move": "Git has no move command: 'move' is not a git command."
          } }],
          out: ["Switched to branch 'fix-db'"], done: "switch moved HEAD onto fix-db. (checkout is the older command that does the same.)",
          hints: ["You want to change branches.", "The command's name means to change.", "git switch fix-db"]
        }
      }, {
        id: "g3.3", title: "Make a branch and switch", file: "~/notes", topic: "git switch -c",
        files: { "hosts.txt": HOSTS }, setup: REPO,
        repo: { c: [CA], b: { main: A } },
        code: ["git switch -c fix-web", "echo web02 >> hosts.txt", "git add hosts.txt", 'git commit -m "Add web02"', "git switch main", "cat hosts.txt"],
        steps: [
          { ln: 1, out: "Switched to a new branch 'fix-web'", git: { b: { "fix-web": A }, h: "fix-web" }, cap: "-c creates the branch and moves onto it.",
            why: "The same as git branch fix-web, then git switch fix-web." },
          { ln: 2, put: { "hosts.txt": ["web01", "db01", "web02"] }, git: { ch: ["hosts.txt"] }, cap: "Add web02.",
            why: "You're on fix-web, so this change is for fix-web." },
          { ln: 3, git: { ch: [], sg: ["hosts.txt"] }, cap: "Stage it.",
            why: "Same steps as always: add, then commit." },
          { ln: 4, out: ["[fix-web 7ab8c38] Add web02", " 1 file changed, 1 insertion(+)"], git: { c: [CW], b: { "fix-web": WEB }, sg: [] },
            cap: "fix-web gets the commit.",
            why: "The branch moves forward. main stays on the first commit." },
          { ln: 5, out: "Switched to branch 'main'", put: { "hosts.txt": HOSTS }, git: { h: "main" }, cap: "Back on main, hosts.txt goes back to main's version.",
            why: "Switching makes the files in your folder match the branch. web02 is safe on fix-web." },
          { ln: 6, out: HOSTS, cap: "No web02 on main.",
            why: "Each branch keeps its own version until you merge." }
        ],
        turn: {
          task: "Make a branch named hotfix and move onto it, in one command.",
          code: ["git switch §0§ hotfix"],
          chips: ["-c", "-d", "-b", "-m"],
          blanks: [{ ok: ["-c", "--create"], no: {
            "-d": "-d wants an existing commit to move to, and hotfix isn't one. It stops: invalid reference.",
            "-b": "-b belongs to the older checkout command. switch stops: unknown switch.",
            "-m": "-m only changes how your edits carry over. switch looks for a hotfix branch: invalid reference."
          } }],
          out: ["Switched to a new branch 'hotfix'"], done: "-c made hotfix and moved you onto it.",
          hints: ["One option creates the branch.", "c is for create.", "git switch -c hotfix"]
        }
      }, {
        id: "g3.4", title: "Merge a branch", file: "~/notes", topic: "git merge",
        files: { "hosts.txt": HOSTS }, setup: REPO.concat(["git switch -q -c fix-db", "echo db02 >> hosts.txt", 'git commit -qam "Add db02"', "git switch -q main"]),
        repo: { c: [CA, ["d38ede6", "Add db02", A]], b: { main: A, "fix-db": "d38ede6" } },
        code: ["git merge fix-db", "cat hosts.txt", "git branch -d fix-db", "git log --oneline"],
        steps: [
          { ln: 1, out: ["Updating 517cb8a..d38ede6", "Fast-forward", " hosts.txt | 1 +", " 1 file changed, 1 insertion(+)"], put: { "hosts.txt": ["web01", "db01", "db02"] },
            git: { b: { main: "d38ede6" } }, cap: "git merge brings fix-db's work into main.",
            why: "Fast-forward: main had nothing new of its own, so Git just moves main's label up to fix-db's commit." },
          { ln: 2, out: ["web01", "db01", "db02"], cap: "db02 is on main now.",
            why: "Merging changes the files in your folder too." },
          { ln: 3, out: "Deleted branch fix-db (was d38ede6).", git: { b: { "fix-db": null } }, cap: "Delete the label. The work is safe in main.",
            why: "-d only deletes a branch that's already merged, so no work gets lost." },
          { ln: 4, out: ["d38ede6 (HEAD -> main) Add db02", "517cb8a Add hosts"], cap: "main has both commits.",
            why: "Branch, commit, merge, delete the branch: the everyday loop." }
        ],
        turn: {
          task: "You're on main. Bring fix-db's work into it.",
          code: ["git §0§ fix-db", "cat hosts.txt"],
          chips: ["merge", "switch", "pull", "add"],
          blanks: [{ ok: ["merge"], no: {
            "switch": "That moves you onto fix-db. main still doesn't have db02.",
            "pull": "pull reads fix-db as the name of another copy of the repo: does not appear to be a git repository.",
            "add": "add looks for a file named fix-db. It stops: did not match any files."
          } }],
          out: ["Updating 517cb8a..d38ede6", "Fast-forward", " hosts.txt | 1 +", " 1 file changed, 1 insertion(+)", "web01", "db01", "db02"],
          done: "fix-db's commit is part of main now.",
          hints: ["You want to join two branches.", "The command's name means to join.", "git merge fix-db"]
        }
      }, {
        id: "g3.5", title: "Fix a merge conflict", file: "~/notes", topic: "conflicts",
        files: { "hosts.txt": ["web01", "db01 down"] },
        setup: REPO.concat(["git switch -q -c fix", "printf 'web01\\ndb01 patched\\n' > hosts.txt", 'git commit -qam "Patch db01"',
          "git switch -q main", "printf 'web01\\ndb01 down\\n' > hosts.txt", 'git commit -qam "Mark db01 down"']),
        repo: { c: [CA, ["0d48177", "Patch db01", A], ["fdbc9f8", "Mark db01 down", A]], b: { main: "fdbc9f8", fix: "0d48177" } },
        code: ["git merge fix", "cat hosts.txt", 'echo "web01" > hosts.txt', 'echo "db01 patched" >> hosts.txt', "git add hosts.txt", 'git commit -m "Merge fix"'],
        steps: [
          { ln: 1, out: ["Auto-merging hosts.txt", "CONFLICT (content): Merge conflict in hosts.txt", "Automatic merge failed; fix conflicts and then commit the result."],
            put: { "hosts.txt": ["web01", "<<<<<<< HEAD", "db01 down", "=======", "db01 patched", ">>>>>>> fix"] }, git: { cf: ["hosts.txt"] },
            cap: "Both branches changed line 2, so Git can't choose. It stops.",
            why: "That's a merge conflict. Git puts both versions in the file, between markers, and waits for you." },
          { ln: 2, out: ["web01", "<<<<<<< HEAD", "db01 down", "=======", "db01 patched", ">>>>>>> fix"], cap: "From <<<<<<< to =======: main's line. After it: fix's line.",
            why: "HEAD is the branch you're on (main). Decide what the line should say, then delete all three marker lines." },
          { ln: 3, put: { "hosts.txt": ["web01"] }, cap: "Write the file the way it should end up.",
            why: "Here the patched line is the right one. In real life you'd fix the file in an editor." },
          { ln: 4, put: { "hosts.txt": ["web01", "db01 patched"] }, cap: "The patched line stays, and the markers are gone.",
            why: "The file is fixed. Git still needs you to say so." },
          { ln: 5, git: { cf: [], sg: ["hosts.txt"] }, cap: "git add marks the conflict as fixed.",
            why: "Staging a file that had a conflict tells Git: this one is sorted out." },
          { ln: 6, out: "[main 41122a6] Merge fix", git: { c: [["41122a6", "Merge fix", "fdbc9f8", "0d48177"]], b: { main: "41122a6" }, sg: [] },
            cap: "A merge commit has two parents: it joins the branches.",
            why: "The two lines in the picture meet here. Conflicts are normal on a team; fixing them is an everyday skill." }
        ],
        turn: {
          task: "The conflict is fixed inside hosts.txt. Mark it fixed, then finish the merge.",
          setup: ["git merge fix", "printf 'web01\\ndb01 patched\\n' > hosts.txt"],
          code: ["git §0§ hosts.txt", 'git §1§ -m "Merge fix"'],
          chips: ["add", "commit", "merge", "restore"],
          blanks: [{ ok: ["add", "stage"], no: {
            "commit": "Git won't commit one file in the middle of a merge. Stage it first.",
            "merge": "A merge is already going, so Git refuses to start another one.",
            "restore": "restore can't take back a file that's in a conflict. It stops with an error."
          } }, { ok: ["commit"], no: {
            "add": "add has no -m. It stops: unknown switch.",
            "merge": "A merge is already going. commit is what finishes it.",
            "restore": "restore reads \"Merge fix\" as a file name. It stops: did not match any file."
          } }],
          out: ["[main 41122a6] Merge fix"], done: "add marked the conflict fixed, and commit finished the merge.",
          hints: ["First stage the fixed file, then save.", "The same two commands as any change.", 'git add hosts.txt, then git commit -m "Merge fix"']
        }
      }]
    }, {
      id: "g4", name: "GitHub",
      labs: [{
        id: "g4.1", title: "Copy a repo from GitHub", file: "~", topic: "git clone",
        setup: ["__seed", "cd ~", "rmdir notes"],
        repo: { x: true, gh: GH0 },
        code: ["git clone \\", "  https://github.com/ana/notes", "cd notes", "git log --oneline", "git status"],
        steps: [
          { ln: [1, 2], out: "Cloning into 'notes'...", git: { x: false, c: [CA], b: { main: A }, o: { main: A } },
            cap: "git clone copies the whole repo from GitHub.",
            why: "You get every file and every commit. GitHub is the website that keeps the team's shared copy; Git is the tool on your computer." },
          { ln: [3, 4], out: "517cb8a (HEAD -> main, origin/main, origin/HEAD) Add hosts", cap: "Go into the copy and list its commits.",
            why: "origin is the name for the GitHub copy. origin/main shows where main is on GitHub." },
          { ln: 5, out: ["On branch main", "Your branch is up to date with 'origin/main'.", "", "nothing to commit, working tree clean"],
            cap: "Your main matches GitHub's main.",
            why: "Up to date as of the last time Git talked to GitHub. It doesn't check again by itself." }
        ],
        turn: {
          task: "Copy github.com/ana/notes to this computer.",
          code: ["git §0§ \\", "  https://github.com/ana/notes"],
          chips: ["clone", "pull", "fetch", "copy"],
          blanks: [{ ok: ["clone"], no: {
            "pull": "pull updates a copy you already have, and there's none here: not a git repository.",
            "fetch": "fetch updates a copy you already have, and there's none here: not a git repository.",
            "copy": "Git has no copy command: 'copy' is not a git command."
          } }],
          out: ["Cloning into 'notes'..."], done: "clone made the notes folder, with every file and commit.",
          hints: ["You want a full copy of the repo.", "The word for an exact copy.", "git clone https://github.com/ana/notes"]
        }
      }, {
        id: "g4.2", title: "Send your commit to GitHub", file: "~/notes", topic: "git push",
        files: { "hosts.txt": HOSTS }, setup: ["__seed", "__clone"],
        repo: CLONED,
        code: ["echo app01 >> hosts.txt", "git add hosts.txt", 'git commit -m "Add app01"', "git status -sb", "git push"],
        steps: [
          { ln: 1, put: { "hosts.txt": ["web01", "db01", "app01"] }, git: { ch: ["hosts.txt"] }, cap: "Add a server.",
            why: "Your copy works like any repo: change, add, commit." },
          { ln: 2, git: { ch: [], sg: ["hosts.txt"] }, cap: "Stage it.",
            why: "Nothing goes to GitHub yet." },
          { ln: 3, out: ["[main 60e81cd] Add app01", " 1 file changed, 1 insertion(+)"], git: { c: [["60e81cd", "Add app01", A]], b: { main: "60e81cd" }, sg: [] },
            cap: "The commit is only on this computer.",
            why: "main moved. origin/main didn't: GitHub doesn't have the commit." },
          { ln: 4, out: "## main...origin/main [ahead 1]", cap: "ahead 1: one commit that GitHub doesn't have yet.",
            why: "-sb is short status plus a branch line. origin/main is where main was on GitHub the last time you checked." },
          { ln: 5, out: ["To https://github.com/ana/notes", "   517cb8a..60e81cd  main -> main"],
            git: { o: { main: "60e81cd" }, gh: { c: [CA, ["60e81cd", "Add app01", A]], b: { main: "60e81cd" } } }, cap: "git push sends your new commit to GitHub.",
            why: "Now GitHub's main matches yours, and your team can get it. Push once the commit is right." }
        ],
        turn: {
          task: "You committed app01. Send it to GitHub, then check.",
          setup: ["echo app01 >> hosts.txt", "git add hosts.txt", 'git commit -qm "Add app01"'],
          code: ["git §0§", "git status -sb"],
          chips: ["push", "pull", "commit", "upload"],
          blanks: [{ ok: ["push"], no: {
            "pull": "pull brings GitHub's work down. Your commit still isn't on GitHub.",
            "commit": "Everything is committed already, so Git says nothing to commit.",
            "upload": "Git has no upload command: 'upload' is not a git command."
          } }],
          out: ["To https://github.com/ana/notes", "   517cb8a..60e81cd  main -> main", "## main...origin/main"], done: "Pushed: no more ahead 1.",
          hints: ["Your commit needs to go up to GitHub.", "The opposite of pull.", "git push"]
        }
      }, {
        id: "g4.3", title: "See what's new on GitHub", file: "~/notes", topic: "git fetch",
        files: { "hosts.txt": HOSTS }, setup: ["__seed", "__clone", "__kim 'Add db02' db02"],
        repo: BEHIND,
        code: ["git status -sb", "git fetch", "git status -sb", "cat hosts.txt"],
        steps: [
          { ln: 1, out: "## main...origin/main", cap: "Git says you're up to date, but it hasn't asked GitHub.",
            why: "status only knows where origin/main was the last time you talked to GitHub. Your teammate Kim has pushed since." },
          { ln: 2, out: FETCHED, git: { c: [CK], o: { main: KIM } }, cap: "git fetch downloads new commits, but doesn't change your files.",
            why: "origin/main moves up to Kim's commit. Your main stays where it was." },
          { ln: 3, out: "## main...origin/main [behind 1]", cap: "behind 1: GitHub has one commit you don't have yet.",
            why: "Fetching is safe any time: it never touches your work." },
          { ln: 4, out: HOSTS, cap: "Your file has no db02 yet.",
            why: "To bring Kim's commit into your main, pull. That's the next lab." }
        ],
        turn: {
          task: "Download GitHub's new commits without changing your files.",
          code: ["git §0§", "git status -sb"],
          chips: ["fetch", "pull", "push", "clone"],
          blanks: [{ ok: ["fetch"], no: {
            "pull": "pull also merges, so your main and your files change.",
            "push": "push sends your work up. GitHub has a commit you don't, so it is rejected.",
            "clone": "clone makes a whole new copy and needs an address. It stops with an error."
          } }],
          out: FETCHED.concat(["## main...origin/main [behind 1]"]), done: "fetch updated origin/main and left your work alone.",
          hints: ["Download only. Don't merge.", "The word means to go and get.", "git fetch"]
        }
      }, {
        id: "g4.4", title: "Get the new work", file: "~/notes", topic: "git pull",
        files: { "hosts.txt": HOSTS }, setup: ["__seed", "__clone", "__kim 'Add db02' db02"],
        repo: BEHIND,
        code: ["git pull", "cat hosts.txt", 'git log -1 --format="%an: %s"'],
        steps: [
          { ln: 1, out: PULLED, put: { "hosts.txt": ["web01", "db01", "db02"] }, git: { c: [CK], o: { main: KIM }, b: { main: KIM } },
            cap: "git pull is git fetch, then git merge.",
            why: "It downloads Kim's commit and moves your main up to it. Pull before you start work, so you build on the newest version." },
          { ln: 2, out: ["web01", "db01", "db02"], cap: "db02 is in your file now.",
            why: "Kim added it on another computer; pull brought it here." },
          { ln: 3, out: "Kim: Add db02", cap: "The newest commit is Kim's.",
            why: "-1 shows one commit. %an is the author's name and %s the message." }
        ],
        turn: {
          task: "Bring GitHub's new commit into your main.",
          code: ["git §0§", "cat hosts.txt"],
          chips: ["pull", "fetch", "merge", "push"],
          blanks: [{ ok: ["pull"], no: {
            "fetch": "fetch downloads it, but your main and your files stay the same.",
            "merge": "merge only uses what's already downloaded. Nothing was fetched yet, so nothing changes.",
            "push": "push sends work up. GitHub has a commit you don't, so it is rejected."
          } }],
          out: PULLED.concat(["web01", "db01", "db02"]), done: "pull fetched Kim's commit and moved your main up to it.",
          hints: ["Download and merge in one go.", "The opposite of push.", "git pull"]
        }
      }, {
        id: "g4.5", title: "Put a branch on GitHub", file: "~/notes", topic: "git push -u",
        files: { "hosts.txt": HOSTS }, setup: ["__seed", "__clone"],
        repo: CLONED,
        code: ["git switch -c add-app01", "echo app01 >> hosts.txt", 'git commit -am "Add app01"', "git push -u origin add-app01"],
        steps: [
          { ln: 1, out: "Switched to a new branch 'add-app01'", git: { b: { "add-app01": A }, h: "add-app01" }, cap: "Make a branch for the change.",
            why: "Name a branch for what it does. Teams rarely commit straight to main." },
          { ln: 2, put: { "hosts.txt": ["web01", "db01", "app01"] }, git: { ch: ["hosts.txt"] }, cap: "Add app01.",
            why: "The change is on the add-app01 branch." },
          { ln: 3, out: ["[add-app01 60e81cd] Add app01", " 1 file changed, 1 insertion(+)"], git: { c: [["60e81cd", "Add app01", A]], b: { "add-app01": "60e81cd" }, ch: [] },
            cap: "-a stages every changed file, so add and commit happen in one step.",
            why: "-a only picks up files Git already tracks. New files still need git add." },
          { ln: 4, out: ["To https://github.com/ana/notes", " * [new branch]      add-app01 -> add-app01", "branch 'add-app01' set up to track 'origin/add-app01'."],
            git: { o: { "add-app01": "60e81cd" }, gh: { c: [CA, ["60e81cd", "Add app01", A]], b: { main: A, "add-app01": "60e81cd" } } },
            cap: "The branch is on GitHub now.",
            why: "-u links your branch to GitHub's. After that, plain git push and git pull know where to go." }
        ],
        turn: {
          task: "You're on a new branch, fix-dns. Put it on GitHub and link it.",
          setup: ["git switch -q -c fix-dns"],
          code: ["git push §0§ origin fix-dns"],
          chips: ["-u", "-f", "-d", "--all"],
          blanks: [{ ok: ["-u", "--set-upstream"], no: {
            "-f": "-f forces the push. The branch goes up but isn't linked, and forcing can wipe out a teammate's work.",
            "-d": "-d deletes the branch on GitHub, and there isn't one there yet. It stops with an error.",
            "--all": "--all pushes every branch and can't be mixed with a branch name. It stops with an error."
          } }],
          out: ["To https://github.com/ana/notes", " * [new branch]      fix-dns -> fix-dns", "branch 'fix-dns' set up to track 'origin/fix-dns'."],
          done: "fix-dns is on GitHub and linked to your branch.",
          hints: ["One option links the two branches.", "u is for upstream: the GitHub branch yours follows.", "git push -u origin fix-dns"]
        }
      }]
    }, {
      id: "g5", name: "Working as a team",
      labs: [{
        id: "g5.1", title: "Start new work the right way", file: "~/notes", topic: "pull, then branch",
        files: { "hosts.txt": HOSTS }, setup: ["__seed", "__clone", "__kim 'Add db02' db02"],
        repo: BEHIND,
        code: ["git switch main", "git pull", "git switch -c add-web02"],
        steps: [
          { ln: 1, out: ["Already on 'main'", "Your branch is up to date with 'origin/main'."], cap: "Start from main.",
            why: "New work should start from main. Up to date only means up to date with what Git saw last time." },
          { ln: 2, out: PULLED, put: { "hosts.txt": ["web01", "db01", "db02"] }, git: { c: [CK], o: { main: KIM }, b: { main: KIM } },
            cap: "Get the team's newest main.",
            why: "Kim's commit comes down. Skip this and your work starts from an old main, which means conflicts later." },
          { ln: 3, out: "Switched to a new branch 'add-web02'", git: { b: { "add-web02": KIM }, h: "add-web02" }, cap: "Now branch off for your own work.",
            why: "One branch per change, named for what it does. It becomes one pull request." }
        ],
        turn: {
          task: "Get the newest main before you branch off.",
          code: ["git switch main", "git §0§", "git switch -c add-web02"],
          chips: ["pull", "fetch", "push", "status"],
          blanks: [{ ok: ["pull"], no: {
            "fetch": "fetch downloads Kim's commit, but your main doesn't move, so your branch starts from the old one.",
            "push": "push sends your work up. GitHub is ahead of you, so it is rejected.",
            "status": "status only reports. Nothing comes down from GitHub."
          } }],
          out: ["Already on 'main'", "Your branch is up to date with 'origin/main'."].concat(PULLED, ["Switched to a new branch 'add-web02'"]),
          done: "Your branch starts from the newest main, Kim's work included.",
          hints: ["main has to catch up with GitHub first.", "Download and merge in one go.", "git pull"]
        }
      }, {
        id: "g5.2", title: "Update a pull request", file: "~/notes", topic: "review changes",
        files: { "hosts.txt": ["web01", "db01", "web02"] },
        setup: ["__seed", "__clone", "git switch -q -c add-web02", "echo web02 >> hosts.txt", 'git commit -qam "Add web02"', "git push -q -u origin add-web02"],
        repo: { c: [CA, CW], b: { main: A, "add-web02": WEB }, h: "add-web02", o: { main: A, "add-web02": WEB }, gh: { c: [CA, CW], b: { main: A, "add-web02": WEB } } },
        code: ["echo web03 >> hosts.txt", 'git commit -am "Add web03"', "git push", "git log --oneline"],
        steps: [
          { ln: 1, put: { "hosts.txt": ["web01", "db01", "web02", "web03"] }, git: { ch: ["hosts.txt"] }, cap: "Kim reviewed your pull request: please add web03 too.",
            why: "A pull request (PR) asks the team to review a branch on GitHub, then merge it into main. Reviewers comment there." },
          { ln: 2, out: ["[add-web02 7db8fbe] Add web03", " 1 file changed, 1 insertion(+)"], git: { c: [["7db8fbe", "Add web03", WEB]], b: { "add-web02": "7db8fbe" }, ch: [] },
            cap: "Commit the fix on the same branch.",
            why: "No new branch: the PR belongs to add-web02." },
          { ln: 3, out: ["To https://github.com/ana/notes", "   7ab8c38..7db8fbe  add-web02 -> add-web02"],
            git: { o: { "add-web02": "7db8fbe" }, gh: { c: [CA, CW, ["7db8fbe", "Add web03", WEB]], b: { main: A, "add-web02": "7db8fbe" } } },
            cap: "Push again. The pull request updates by itself.",
            why: "A PR follows its branch: every push to add-web02 shows up in it." },
          { ln: 4, out: ["7db8fbe (HEAD -> add-web02, origin/add-web02) Add web03", "7ab8c38 Add web02", "517cb8a (origin/main, origin/HEAD, main) Add hosts"],
            cap: "Two commits on the branch, both on GitHub.",
            why: "Once the reviewers approve, someone merges the PR on GitHub." }
        ],
        turn: {
          task: "You committed the reviewer's fix. Send it to the open pull request.",
          setup: ["echo web03 >> hosts.txt", 'git commit -qam "Add web03"'],
          code: ["git §0§"],
          chips: ["push", "pull", "merge", "clone"],
          blanks: [{ ok: ["push"], no: {
            "pull": "pull brings GitHub's work down. Your fix stays on this computer.",
            "merge": "merge joins branches on this computer. Nothing goes to GitHub.",
            "clone": "clone makes a new copy and needs an address. It stops with an error."
          } }],
          out: ["To https://github.com/ana/notes", "   7ab8c38..7db8fbe  add-web02 -> add-web02"], done: "The PR now shows both commits.",
          hints: ["The branch is already linked to GitHub.", "Send it up, with no options needed.", "git push"]
        }
      }, {
        id: "g5.3", title: "After the merge", file: "~/notes", topic: "clean up",
        files: { "hosts.txt": ["web01", "db01", "web02"] },
        setup: ["__seed", "__clone", "git switch -q -c add-web02", "echo web02 >> hosts.txt", 'git commit -qam "Add web02"', "git push -q -u origin add-web02", "__ghmerge add-web02"],
        repo: { c: [CA, CW], b: { main: A, "add-web02": WEB }, h: "add-web02", o: { main: A, "add-web02": WEB },
          gh: { c: [CA, CW, ["8a31cf3", "Merge pull request #1 from ana/add-web02", A, WEB]], b: { main: "8a31cf3" } } },
        code: ["git switch main", "git pull", "git branch -d add-web02", "git fetch --prune"],
        steps: [
          { ln: 1, out: ["Switched to branch 'main'", "Your branch is up to date with 'origin/main'."], put: { "hosts.txt": HOSTS }, git: { h: "main" },
            cap: "The team merged your PR on GitHub. Go back to main.",
            why: "Your main doesn't have web02 yet: the merge happened on GitHub." },
          { ln: 2, out: ["From https://github.com/ana/notes", "   517cb8a..8a31cf3  main       -> origin/main", "Updating 517cb8a..8a31cf3", "Fast-forward", " hosts.txt | 1 +", " 1 file changed, 1 insertion(+)"],
            put: { "hosts.txt": ["web01", "db01", "web02"] }, git: { c: [["8a31cf3", "Merge pull request #1 from ana/add-web02", A, WEB]], b: { main: "8a31cf3" }, o: { main: "8a31cf3" } },
            cap: "Pull the merged main.",
            why: "GitHub made a merge commit with two parents. Your main moves up to it, web02 included." },
          { ln: 3, out: "Deleted branch add-web02 (was 7ab8c38).", git: { b: { "add-web02": null } }, cap: "Delete your branch: its work is in main.",
            why: "-d checks the branch is merged first, so nothing gets lost." },
          { ln: 4, out: ["From https://github.com/ana/notes", " - [deleted]         (none)     -> origin/add-web02"], git: { o: { "add-web02": null } },
            cap: "--prune drops labels for branches GitHub deleted.",
            why: "Branch, push, pull request, review, merge, clean up: that's how every MyNextCert update ships." }
        ],
        turn: {
          task: "Your pull request is merged and you're on main. Delete your branch on this computer.",
          setup: ["git switch -q main", "git pull -q"],
          code: ["git branch §0§ add-web02"],
          chips: ["-d", "-m", "-c", "-r"],
          blanks: [{ ok: ["-d", "--delete", "-D"], no: {
            "-m": "-m renames a branch. Here it would rename main to add-web02.",
            "-c": "-c copies main to a new branch named add-web02, and that name is taken: already exists.",
            "-r": "-r lists GitHub's branches. It doesn't take a branch name, so it stops with an error."
          } }],
          out: ["Deleted branch add-web02 (was 7ab8c38)."], done: "The branch is gone, and its work lives on in main.",
          hints: ["One option deletes a branch.", "d is for delete.", "git branch -d add-web02"]
        }
      }, {
        id: "g5.4", title: "A secret got committed", file: "~/notes", topic: "git rm --cached",
        files: { "hosts.txt": HOSTS, "pass.txt": PASS }, setup: REPO.concat(["git add pass.txt", 'git commit -qm "Add notes"']),
        repo: { c: [CA, ["e15fea3", "Add notes", A]], b: { main: "e15fea3" } },
        code: ["git rm --cached pass.txt", 'echo "pass.txt" >> .gitignore', "git add .gitignore", 'git commit -m "Untrack pass.txt"', "git log --oneline"],
        steps: [
          { ln: 1, out: "rm 'pass.txt'", git: { sg: ["pass.txt (removed)"], nw: ["pass.txt"] }, cap: "Commit e15fea3 saved a password. Stop tracking the file.",
            why: "--cached removes it from the repo but leaves it in your folder. The next commit records the removal." },
          { ln: 2, put: { ".gitignore": ["pass.txt"] }, git: { nw: [".gitignore"] }, cap: "Ignore it, so it can't get added again.",
            why: "Now Git acts like it can't see pass.txt." },
          { ln: 3, git: { nw: [], sg: [".gitignore", "pass.txt (removed)"] }, cap: "Stage .gitignore too.",
            why: "Both changes go in one commit." },
          { ln: 4, out: ["[main f4be0d1] Untrack pass.txt", " 2 files changed, 1 insertion(+), 1 deletion(-)", " create mode 100644 .gitignore", " delete mode 100644 pass.txt"],
            git: { c: [["f4be0d1", "Untrack pass.txt", "e15fea3"]], b: { main: "f4be0d1" }, sg: [] }, cap: "From now on, pass.txt is out of the repo.",
            why: "The file is still in your folder, and Git ignores it." },
          { ln: 5, out: ["f4be0d1 (HEAD -> main) Untrack pass.txt", "e15fea3 Add notes", "517cb8a Add hosts"], cap: "But the password is still inside e15fea3, for good.",
            why: "Anyone with a copy can read it from the history. Treat it as leaked: change the password now." }
        ],
        turn: {
          task: "Stop tracking pass.txt, but keep the file in your folder.",
          code: ["git rm §0§ pass.txt", "git status -s"],
          chips: ["--cached", "-f", "-r", "--keep"],
          blanks: [{ ok: ["--cached"], no: {
            "-f": "-f deletes the file from your folder too.",
            "-r": "-r is for folders, and it still deletes pass.txt from your folder.",
            "--keep": "rm has no --keep option. It stops: unknown option."
          } }],
          out: ["rm 'pass.txt'", "D  pass.txt", "?? pass.txt"], done: "Removed from the repo, still in your folder. Next: .gitignore it, commit, change the password.",
          hints: ["Remove it from the repo only.", "The option means: only from Git's records (its cache).", "git rm --cached pass.txt"]
        }
      }, {
        id: "g5.5", title: "Project: undo a bad change", file: "~/notes", topic: "log, revert",
        files: { "hosts.txt": ["web01", "db01", "db02", "web02"], "users.txt": ["ana", "kim", "svc-backup"] },
        setup: ["git init -q", "printf 'web01\\ndb01\\n' > hosts.txt", "printf 'ana\\nkim\\n' > users.txt", "git add .", 'git commit -qm "Start the repo"',
          "echo db02 >> hosts.txt", 'git -c user.name=Kim commit -qam "Add db02"', "echo svc-backup >> users.txt", 'git -c user.name=Sam commit -qam "Add backup user"',
          "echo web02 >> hosts.txt", 'git -c user.name=Kim commit -qam "Add web02"'],
        repo: { c: [["ff46d8a", "Start the repo"], ["a63fb7a", "Add db02", "ff46d8a"], ["e4952e7", "Add backup user", "a63fb7a"], ["a4eb570", "Add web02", "e4952e7"]], b: { main: "a4eb570" } },
        code: ['git log --format="%h %an %s"', "git log --oneline users.txt", "git revert --no-edit e4952e7", "cat users.txt"],
        steps: [
          { ln: 1, out: ["a4eb570 Kim Add web02", "e4952e7 Sam Add backup user", "a63fb7a Kim Add db02", "ff46d8a Ana Start the repo"],
            cap: "An alert: an unknown account, svc-backup. Who changed what?",
            why: "%h is the short ID, %an the author's name and %s the message. Newest first." },
          { ln: 2, out: ["e4952e7 Add backup user", "ff46d8a Start the repo"], cap: "Only two commits ever touched users.txt.",
            why: "Put a file name after git log to see only the commits that changed it. e4952e7, by Sam, added the account." },
          { ln: 3, out: ["[main 860d93f] Revert \"Add backup user\"", " 1 file changed, 1 deletion(-)"], put: { "users.txt": ["ana", "kim"] },
            git: { c: [["860d93f", "Revert \"Add backup user\"", "a4eb570"]], b: { main: "860d93f" } }, cap: "git revert makes a new commit that undoes e4952e7.",
            why: "The bad commit and its undo both stay on record. On a shared branch, undo with revert, not by rewriting history." },
          { ln: 4, out: ["ana", "kim"], cap: "svc-backup is gone from the file.",
            why: "Now report it: who made the account, and what did it do? The history is your evidence." }
        ],
        turn: {
          task: "Undo commit e4952e7, and keep it in the history.",
          code: ["git §0§ --no-edit e4952e7"],
          chips: ["revert", "reset", "restore", "rm"],
          blanks: [{ ok: ["revert"], no: {
            "reset": "reset moves the branch back and can throw commits away. Here it stops: unknown option.",
            "restore": "restore works on files, not commits. It stops: unknown option.",
            "rm": "rm removes files, not commits. It stops: unknown option."
          } }],
          out: ["[main 860d93f] Revert \"Add backup user\"", " 1 file changed, 1 deletion(-)"],
          done: "That was the last Git lab. You can save, branch, merge, share on GitHub and undo safely.",
          hints: ["Undo it with a new commit.", "The command's name means to go back.", "git revert --no-edit e4952e7"]
        }
      }]
    }]
  };
})();
