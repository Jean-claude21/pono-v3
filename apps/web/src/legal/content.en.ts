import type { LegalPages } from './content.ts';

// The legal pages in English. Same pages and sections as content.fr.ts.
export const legalEn: LegalPages = {
  notice: {
    title: 'Legal notice',
    lead: 'Who publishes Pono, who hosts it, and how to reach us.',
    sections: [
      {
        id: 'editeur',
        title: 'Publisher',
        html: `<p>Pono is an online service that helps build applications with an artificial intelligence agent. It is published by <strong>Kete</strong> (<a href="https://kete.digital">kete.digital</a>), an independent business.</p>
<ul><li><strong>Contact:</strong> <a href="mailto:contact@kete.digital">contact@kete.digital</a></li></ul>`,
      },
      {
        id: 'hebergement',
        title: 'Hosting',
        html: `<ul>
<li><strong>Application server:</strong> Contabo GmbH, Aschauer Straße 32a, 81549 Munich, Germany.</li>
<li><strong>Database:</strong> Neon, Inc. The data is stored in a data centre in Frankfurt, Germany (European Union).</li>
</ul>`,
      },
      {
        id: 'propriete',
        title: 'Intellectual property',
        html: `<p>The Pono name, texts, interface and code belong to Kete. Any reproduction without written consent is forbidden.</p>
<p>The code and content of your projects belong to you. See the <a href="/legal/terms">terms of use</a>.</p>`,
      },
      {
        id: 'signaler',
        title: 'Report content or a vulnerability',
        html: '<p>To report unlawful content or a security vulnerability, write to <a href="mailto:contact@kete.digital">contact@kete.digital</a> describing the problem. Please do not exploit a vulnerability beyond what is needed to show it.</p>',
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    lead: 'The rules between Kete, which publishes Pono, and you who use it. They apply as soon as you create your account.',
    sections: [
      {
        id: 'definitions',
        title: 'Definitions',
        html: `<ul>
<li><strong>Kete:</strong> the independent business that publishes and runs Pono (see the <a href="/legal/notice">legal notice</a>).</li>
<li><strong>Pono:</strong> the online service, its console and its connector for artificial intelligence assistants.</li>
<li><strong>You:</strong> the person who creates a Pono account and accepts these terms.</li>
</ul>`,
      },
      {
        id: 'acces',
        title: 'Access to the service',
        html: `<p>You enter Pono with a GitHub account. You must be old enough under GitHub's rules and your country's law to accept these terms.</p>
<p>Pono may be kept to a list of accounts: the sign-in page then says so, and nothing is created for an account that is not on it. No payment is asked today.</p>`,
      },
      {
        id: 'compte',
        title: 'Your account',
        html: `<p>Your account is personal. You keep control of the GitHub account that opens Pono. If you think someone else has access to it, write to us straight away.</p>
<p>You agree not to use Pono for anything illegal, to harm other people, or to attack the service.</p>`,
      },
      {
        id: 'contenus',
        title: 'Your projects and your data',
        html: '<p>The code, texts and data of your projects belong to you. Kete only uses them to run Pono for you. The <a href="/legal/privacy">privacy policy</a> says what Pono keeps and why.</p>',
      },
      {
        id: 'disponibilite',
        title: 'Availability and liability',
        html: '<p>Kete does its best to keep Pono running without interruption, but cannot guarantee it. Kete is liable for direct damage caused by a proven breach of its obligations, and not for indirect damage.</p>',
      },
      {
        id: 'fin',
        title: 'Closing the account',
        html: '<p>You can ask for your account to be deleted at any time by writing to <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Kete may close an account used against these terms, after warning you when possible.</p>',
      },
      {
        id: 'modification',
        title: 'Changes to these terms',
        html: '<p>Kete may change these terms. The new version is dated and shown to you at your next sign-in: you accept it to continue, or ask for your account to be deleted.</p>',
      },
      {
        id: 'droit',
        title: 'Governing law and disputes',
        html: '<p>These terms are governed by the law of the country where Kete operates, subject to the mandatory rules of your country. In case of disagreement, we first look for an amicable solution for 30 days.</p>',
      },
    ],
  },
  privacy: {
    title: 'Privacy policy',
    lead: 'What Pono keeps about you, why, and who it entrusts it to. This page describes what Pono really does today.',
    sections: [
      {
        id: 'responsable',
        title: 'Who is responsible for your data',
        html: '<p>Kete, which publishes Pono. For any question about your data: <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'donnees',
        title: 'The data Pono keeps',
        html: `<ul>
<li><strong>Your GitHub account:</strong> its numeric id, your username, your display name and, when GitHub shares it, your primary verified e-mail address. </li>
<li><strong>Your GitHub authorization:</strong> the token GitHub hands Pono at sign-in, encrypted (AES-256-GCM) and bound to your account. Pono only uses it to create a new project's repository in your GitHub account (and delete it if you ask when deleting the project) or, when you import an existing repository, to list the repositories you administer (read on demand, never kept) and prepare the one you choose, and renews it when it expires. You can revoke it at any time in GitHub's settings (authorized applications).</li>
<li><strong>Your projects:</strong> their name, the idea you write, their framing (the chosen method, your answers: for whom, main uses, success, tone, what to avoid, and the agreed phases, also written in your repository), the address of the repository created in your GitHub account (or of the existing repository you imported, and the fact that it was imported) and the steps of their creation. For each project, Pono creates a production database and a staging one in its own Neon account (Frankfurt); their connection addresses are encrypted and never shown. You can take these databases back to your own Neon account: they then change owner, with their data. You can also download a copy: Pono sends it straight to your browser and keeps none of it; the link opens once, within 10 minutes, and Pono keeps only a fingerprint of it. If you leave Pono and keep everything, Pono erases what it holds of the project, including the databases’ address, and touches neither your repository, nor your databases, nor your site.</li>
<li><strong>Your methods:</strong> the methods you write to frame and build your projects (questions, phases, requirements), kept in your library and visible to you only, until your account is deleted.</li>
<li><strong>A project’s calendar address:</strong> if you create it, Pono keeps only a fingerprint of its token (never the address itself), the language chosen and its date, until you create a new one or the project is deleted. Your calendar reads the plan’s milestones and due dates at its own pace; Pono does not know which calendar uses it.</li>
<li><strong>The verifier’s opinion:</strong> when a PR is ready, a separate session of your agent looks at captures of the application (in your sandbox, with your subscription) and judges each criterion. Pono keeps its opinion (pass, fail or unclear, one sentence per criterion) with the spec, as long as the project exists, and the captures it cites as proof: those of its last verification only, deleted if you abandon the spec; the captures of the pages it saw are kept for the next spec, which compares them with its own pages: those of a merged spec replace the earlier ones of the same page, those of an abandoned spec are deleted, and all go with the project.</li>
<li><strong>Your project photos:</strong> the ones you add (in the console, or through your assistant with an image's address), with their description. Pono reduces them (2000 px at most) and removes their metadata (camera, date, GPS location) before keeping them; 24 per project at most. When your agent puts one in your site, a copy goes into your repository. Pono also notes each image your agent places in your repository (its source and path, never the image), for the limit of generated images.</li>
<li><strong>Your application’s secrets:</strong> the keys you give in the console (e-mail service, payment…), with their name, their scope and, if you say so, the service they call; and the key requests made by your agent or your assistant (name and reason). Each value is encrypted (AES-256-GCM) on receipt and never shown again, nor written to the journal, which keeps only the name. “Development” keys are copied into your sandbox, where your agent and your application read them; “production” keys never enter it. Pono checks that no value leaves in a commit.</li>
<li><strong>Your linked tools:</strong> the key of each account you link (hosting, database, e-mail, payments, error tracking, audience measurement), or the username and password when you prefer to give them, encrypted on receipt (AES-256-GCM) and never shown again; when a server asks you to sign in at its own site, the access it gives Pono, encrypted the same way, renewed while the account is linked and handed back when you remove it, if that server allows it; the name you give it, the ones you choose by default for your new projects, your server’s address if there is one, the account’s name and its teams, servers, organisations or domains, as the tool gives them; and the account each project uses, with the address its e-mails are sent from. Pono uses the key to try it and to do what you choose: create and delete a project’s databases, create and delete its sending key, put its test release online and take it down. <strong>When you publish a test release</strong>, Pono puts on the project’s repository a key that reads it and cannot write to it, and hands it to your host with the staging database’s address and the project’s development secrets (never the production ones). It keeps the site’s address, the history of releases, the end of the host’s message when one fails, without your secrets, and an image of the home page. Taking the test release down, or deleting the project, deletes the site and these keys. <strong>When you go live</strong>, it does the same for the version your customers see, with the production database and secrets; it copies the database first and keeps that one copy until the next. See the <a href="/legal/processing">data processing agreement</a>. <strong>If you give your domain</strong>, Pono keeps its name, the records asked for and what it reads in the public DNS, and gives it to your host so that it serves your site at that address. It asks for no access to whoever manages your domain. All of it is erased when you remove the domain, the live version or the project. <strong>If you choose an error tracking tool</strong> (GlitchTip or Sentry), Pono creates a project there, or takes back the one it had created, and keeps its sending address among the production secrets. Your live application then sends its errors there itself: the message, without e-mail addresses, the first lines of the trace and the page, without parameters. Pono reads nothing there. If you stop, what the tool already holds stays there: you erase it there yourself. <strong>If you choose an audience tool</strong> (Umami or PostHog), Pono creates a site there, or takes the one you choose, and keeps its sending address among the production secrets; in PostHog, it turns on counting without a cookie in the project you choose. The browsers of your live site’s visitors then send the pages seen to the tool themselves, without a cookie. When you look at the figures of a project, Pono asks that tool and your live application for them, once an hour at most, and keeps their last answer: totals, such as a number of sign-ups, never a list of your customers. Pono reads only totals and the most viewed pages there, when you open the page or ask for them in the chat, once an hour at most unless you ask to read again; it keeps the last reading, replaced by the next one and erased with the project. <strong>If you write a loop</strong> (“when this figure moves, do that”), Pono keeps the sentence and your request, and reads these figures itself once a day; it keeps the last reading with the loop, and the figures read in the spec it proposes to you. All of it is erased when you remove the loop or the project; a spec already proposed stays with the project. <strong>If you set a goal</strong>, Pono keeps the target, its two stops and what you wish, reads that figure the same way once a day, and keeps the figure before and after for each try. All of it is erased when you remove the goal or the project; the specs stay with the project. If you stop, what the tool already holds stays there. Your account’s key is never given to your agent: in a project where you leave this open, it asks Pono to read for it a few things of that project alone (the staging database’s tables, size and running queries, the state of the sending domain, the state and message of the test release) or the tool’s documentation. <strong>If you link an MCP server of your choice</strong>, Pono keeps its address, its encrypted key if it asks for one, and the list of actions it announces. In a project where you open it, your agent asks Pono to do these actions there, under your settings; what it sends and what comes back goes through Pono without being kept. When an action needs your agreement, Pono keeps the request: its values, the reason the agent wrote, your decision and the server’s answer. All of it is erased with the project. These services are yours: their own terms apply. You remove an account in Connections.</li>
<li><strong>The checks of each project:</strong> the level you choose for each one (off, warns, blocks). For security, a separate session of your agent (in your sandbox, with your subscription) reads the lines changed by the pull request and the list of dependencies known as dangerous, which the package manager asks its public registry for. For the reviewer, another session also reads the files touched, the names of the project’s files and its written rules (AGENTS.md), never a file of keys. Pono keeps what they found (severity, title, file, one or two sentences) with the spec, as long as the project exists; the journal keeps only counts. For the load, Pono itself opens the public pages of your test release, many times at once, without an account and without typing anything, and keeps the addresses of the pages, the response times and the number of errors of the last twenty trials.</li>
<li><strong>The review of each spec:</strong> when a spec reaches staging, a separate session of your agent (in your sandbox, with your subscription) reads the spec, the verifier’s opinion and the plan files of your repository, then writes a review: what held, what the plan should change, the lessons, and sometimes the next spec, which waits for your yes, or which Pono builds in your autonomous work windows if you chose so (it then waits for your yes before staging, unless you chose that Pono puts it in test when every check is good). Pono keeps this review with the spec, as long as the project exists; the journal keeps only counts.</li>
<li><strong>What waits for your decision:</strong> the home screen lists, from your specs and the key requests, what waits for your word; nothing more is kept for it. If you leave it on, Pono sends you one e-mail per new wait (the project name, the spec or the key, the link to decide) to your GitHub account’s address, and keeps your choice and a mark of each e-mail sent (the wait it announced and its date, never its content) so it is never sent twice, until your account is deleted. You can turn these e-mails off on the home screen.</li>
<li><strong>Your acceptance of the terms:</strong> the accepted version and its date.</li>
<li><strong>Your sessions:</strong> a fingerprint of each open session and its end date, never the session itself.</li>
<li><strong>Your skills:</strong> the text and pictures of the skills you add, where they come from, and those you turn on or off in each project. They are private to your account and given to your agent in the projects where you turn them on. To read one before you add it, Pono asks GitHub for the public repository; for your search in the public directory skills.sh, it sends only your words, with nothing that identifies you. You remove a skill in Skills.</li>
<li><strong>Your connected agents:</strong> the Claude Code subscription token or the Codex sign-in file you paste, encrypted on arrival (AES-256-GCM, key kept on the server only) and bound to your account. Pono never shows it again; it only opens it to start a piece of work you ask for or allow in a project's autonomy settings. If an agent reaches its usage limit, Pono may let your other connected agent go on with the same spec: that agent then receives the project's code and the spec. You can refuse it in each project.</li>
<li><strong>Your summary by e-mail:</strong> if you ask for it, the days, the hour and the time zone you choose. At that moment Pono sends you what waits for you, what moved and the captures of the specs to review, through the same e-mail service. You stop it on your home; Pono then erases this setting.</li>
<li><strong>What breaks in your live release:</strong> the error’s message, the first lines of its stack, the page without its parameters, how many times and when. Pono removes e-mail addresses, tokens and long numbers before keeping them. It also opens your site’s home page every hour and reads the result of your repository’s checks. This serves to tell you, or to write the spec that repairs it, which your agent reads. It is deleted 30 days after the last time, or with the project.</li>
<li><strong>What wakes Pono:</strong> for each project, whether Pono listens to your repository’s issues and to the remarks on your PRs, and the bells you create (name, instruction, level, date of the last ring). Of each message received (issue, remark, message of a tool), Pono keeps the title, an excerpt, the link, its author’s GitHub username, how many times, the dates and what it did of it. It removes e-mail addresses, tokens and long numbers before keeping them. These messages are deleted 30 days after they last came, sooner beyond 200 per project; those whose spec is still open, or that wait for their turn, stay until then.</li>
<li><strong>Your autonomy settings:</strong> for each project, how far Pono goes without you, what it does when something breaks online, your autonomous work windows (days, hours, time zone), your budget in minutes, the agent that starts, whether your other agent may take over, and whether the dates of the plan and the figures may start or propose work. Pono keeps them as long as the project exists.</li>
<li><strong>Your sign-in to an agent in a project:</strong> if you sign in to Claude Code from a project, you do it on Claude's page. The sign-in is created in that project's sandbox and stays there; your agent can use it. Pono passes on the one-time code you paste without keeping it, and only keeps the date of your sign-in and when it ends. It goes away when you sign out, stop the sandbox or delete the project.</li>
<li><strong>Your quotas:</strong> for each connected agent, the share of your subscription used per window and when it resets, read after your work.</li>
<li><strong>Each project's sandbox:</strong> when you open it (or at your first work), Pono creates at Agent37, in its Europe region, a machine where your agent works on a copy of your project. The subscription token you paste in Connections never enters it: the agent only gets a pass there, of which Pono keeps only a fingerprint. Pono keeps the sandbox's state and the list of addresses it can reach.</li>
<li><strong>Your agent's calls to the model:</strong> they go through Pono, which swaps the pass for your token and sends them on to Anthropic (Claude Code) or OpenAI (Codex). Pono keeps neither their content nor their headers; it only reads how much of your subscription was used.</li>
<li><strong>The included agent (OpenCode):</strong> if you use it, your requests, the project's code and the captures to check go from the sandbox to the included model, through Agent37. Pono keeps neither these exchanges nor the model's key; it keeps, for each sandbox, how much of your trial was used, for as long as your account exists. Do not put sensitive data in it.</li>
<li><strong>Your projects' database history:</strong> the database host keeps 6 hours of history of each database, which allows going back to a moment within those 6 hours; there is no other backup copy today.</li>
<li><strong>Your projects' code:</strong> a copy of the repository (a mirror) on Pono's server, to send it to the sandbox and check your agent's commits before Pono pushes them itself. For each work branch, a database copied from your staging database, at Neon (Frankfurt), deleted when the PR is merged or closed.</li>
<li><strong>Your works' captures:</strong> at each commit of your agent and each step it announces, an image of your application as it runs in the sandbox, taken by a headless browser on Pono's server, kept with the work and visible to you only.</li>
<li><strong>The people on your projects:</strong> if you invite someone, Pono keeps a fingerprint of the link (never the link itself), the role you chose and its end date, until the link is used or you cancel it. Once the person is on the project, Pono keeps their account, their role and the date they joined, until they leave or you remove them. You each see the other’s username. They see the project’s specs (request, criteria, captures, verdicts), its plan and the address of its sites; never your keys, your connected accounts, the thread of your works or your other projects. Their proposals are shown to you with their name and stay in your project after they leave; if they delete their account, the proposals stay without their name.</li>
<li><strong>Your requests for help:</strong> if you ask Pono for help on a project, Pono keeps what you write, the time you chose and the answer, until your next request on this project or until the project is deleted. During that time only, the people who administer Pono can read this project in the console: specs, captures, plan and works threads, without being able to change it. Keys, tokens and e-mail addresses are hidden in the threads. Each page opened is written in the journal and you see it; you close the access whenever you want. Your request is sent to them by e-mail, and their answer is sent to you the same way.</li>
<li><strong>Your specs and your decisions:</strong> each request (its text, criteria, branch, state, PR) and each decision you take on it (yes, change, abandon), with the date and where you took it (console or assistant). Decisions are never changed.</li>
<li><strong>Your works:</strong> the request you give your agent, the feed of what it does (its messages, the commands it runs, the decisions of Pono's rule), its summary, its state and its dates.</li>
<li><strong>The journal:</strong> sign-ins, the acceptance of the terms, the connection or disconnection of an agent the opening, pausing or stopping of a sandbox and the start and end of each work, dated, never the pasted value nor the pass.</li>
<li><strong>Your sandbox instances:</strong> the identifier of each machine opened for your project at Agent37, kept after it stops to tie what it cost Pono to your project. Only Pono's administrator sees these costs; you see your agent's working minutes this month, never an amount.</li>
<li><strong>Pono's errors:</strong> when a step of Pono fails, its kind, its code, its date and a short cleaned message (no token, pass, password or address parameters), grouped by kind; visible to Pono's administrator only, to fix them.</li>
</ul>`,
      },
      {
        id: 'pourquoi',
        title: 'Why',
        html: '<p>To open your account, protect it, prove your agreement to the terms, create your projects (repository and databases), run your agent on your subscription and show you what is left of it. Nothing else: no advertising, no resale, no audience measurement.</p>',
      },
      {
        id: 'duree',
        title: 'How long',
        html: "<p>Your account for as long as it exists. Its journal 12 months: older lines are deleted, and all of them go with your account. A connected agent and its quotas until you choose “Disconnect everywhere” or your account is deleted. Your GitHub authorization for as long as your account exists, or until you revoke it. Your projects, their databases and their works for as long as your account exists, or until you delete the project: its databases, sandbox, specs, works, reviews, photos, secrets and calendar are then deleted, its repository only if you ask; the journal keeps one line saying the project was deleted. Your project photos until you remove them, or the project or your account is deleted. Your application’s secrets until you remove them, or the project or your account is deleted; a key request until you give or dismiss it, then as long as the project exists. A linked tool account until you remove it, or your account is deleted; the sending key made for a project, until the project stops using that tool or is deleted. A sandbox until you stop it: it is then deleted at Agent37 with what it holds, and its passes stop working at once. A session lasts 30 days at most; an expired session is erased at anyone's next sign-in.</p>",
      },
      {
        id: 'acces',
        title: 'Who has access',
        html: `<ul>
<li><strong>Contabo GmbH</strong> (Germany), which hosts Pono's server.</li>
<li><strong>Neon, Inc.</strong>, which hosts Pono's database and your projects' databases in Frankfurt (Germany).</li>
<li><strong>GitHub, Inc.</strong>, where you sign in and where your projects' code lives, in your own account: GitHub knows you use Pono.</li>
<li><strong>Agent37</strong>, which hosts your projects' sandboxes in its Europe region, in Pono's account.</li>
<li><strong>Agent37, OpenRouter and the provider of the included model</strong>, only if you use the included agent: Agent37 sends its calls on through OpenRouter. Agent37 chooses this model, may change it and does not name its provider; it may be outside Europe.</li>
<li><strong>Anthropic, PBC</strong>, to which Pono sends your Claude Code agent's model calls, with your own subscription.</li>
<li><strong>OpenAI, L.L.C.</strong>, to which Pono sends your Codex agent's model calls, with your own ChatGPT subscription.</li>
<li><strong>Cloudflare, Inc.</strong> (Workers AI), which generates the images your agent asks for, on its global network, in Pono's account: it receives the description your agent wrote, never your photos or your account.</li>
<li><strong>Openverse</strong> (WordPress.org), where Pono searches openly licensed photos: it receives the search words your agent wrote; Pono then downloads the chosen photo from the site that hosts it. Nothing of your account is sent.</li>
<li><strong>Resend, Inc.</strong> (United States), which sends the « To decide » e-mails and those of the requests for help: it receives your e-mail address and the message.</li>
</ul>
<p>Inside Pono, the database itself keeps each account apart from the others. Only Pono's administrators see the list of accounts.</p>`,
      },
      {
        id: 'cookies',
        title: 'Cookies',
        html: `<p>Pono uses no measurement or advertising cookie. It only sets:</p>
<ul>
<li><code>pono_session</code>: keeps your session open, 30 days.</li>
<li><code>pono_oauth_state</code>: protects the sign-in with GitHub, 10 minutes.</li>
<li><code>pono_locale</code>: remembers your language, 400 days.</li>
<li><code>pono_theme</code>: remembers your light, dark or automatic theme, 1 year.</li>
<li><code>pono_zone</code>: remembers your time zone, to write hours in yours, 1 year.</li>
</ul>`,
      },
      {
        id: 'droits',
        title: 'Your rights',
        html: '<p>On the console\'s <a href="/account">Account</a> page, or by asking your assistant, you can download a copy of your data (a JSON file, without any sealed value) and delete your account: all your projects are deleted as when you delete a project, then your account, your journal and everything tied to it; your repositories stay unless you ask to delete them too. The copy link given to your assistant opens once, within 10 minutes; Pono keeps only a fingerprint of it. To have something corrected, or for any question, write to <a href="mailto:contact@kete.digital">contact@kete.digital</a>. You can also turn to your country\'s data protection authority.</p>',
      },
      {
        id: 'changements',
        title: 'Changes to this policy',
        html: '<p>This page changes when Pono keeps new data or entrusts data to a new provider. The date at the top of the page says when it changed.</p>',
      },
    ],
  },
  processing: {
    title: 'Data processing agreement',
    lead: 'What Pono does with the data of your application’s customers, once you put it online with Pono.',
    sections: [
      {
        id: 'roles',
        title: 'Who decides, who carries out',
        html: '<p>Your application may keep data about your own customers: accounts, orders, messages. You decide on this data and its use: you are its controller. Kete, the publisher of Pono, processes it only on your behalf: it is the processor within the meaning of Article 28 of the GDPR. This agreement completes the <a href="/legal/terms">terms of use</a> and holds for as long as Pono keeps data for you.</p>',
      },
      {
        id: 'objet',
        title: 'Which data, what for',
        html: '<p>The data your application writes in its production database. Pono keeps it in that database, copies it before each release and puts the copy back if you ask. It does not read it, analyse it, use it for itself or give it to your agent: the agent works on a separate staging database.</p><p>When your live release answers, Pono keeps an image of its home page, as a visitor sees it.</p><p>When a page breaks for a visitor, your application sends Pono the error’s message, the start of its stack and the page, without its parameters or what the visitor typed. When you look at the project’s figures, your application answers Pono with totals, with nothing that names a person. Pono removes e-mail addresses, tokens and long numbers, then uses it to propose a repair, which your agent reads. If your code writes other customer data in its error messages, it may be found there: avoid it.</p><p>When you create a bell, the tool you plug into it sends Pono the message you chose. Pono removes e-mail addresses, tokens and long numbers from it too; a name or free text stays. Send only what your agent needs.</p>',
      },
      {
        id: 'instructions',
        title: 'Your instructions',
        html: '<p>Pono acts on what you do in the console or in your assistant: go live, go back to the version before, put the database back, take the site offline, copy or take back the databases, leave Pono, delete the project. Each one is written in your account’s journal. If an instruction seems against the law, Kete tells you.</p>',
      },
      {
        id: 'securite',
        title: 'Security and confidentiality',
        html: '<ul><li>The database’s address and the production keys are encrypted (AES-256-GCM) and never shown.</li><li>Production keys never go into your agent’s sandbox.</li><li>The people you invite to a project have access neither to its database nor to its keys.</li><li>The database is reached over an encrypted connection.</li><li>In the console, Pono’s administration sees the content of a project only if you ask for help, for the time you choose, without access to the database or the keys.</li><li>Only the person who administers Pono can access the servers, to run them or to answer your request, and is bound to confidentiality.</li></ul>',
      },
      {
        id: 'sous-traitants',
        title: 'Pono’s sub-processors',
        html: '<ul><li><strong>Neon, Inc.</strong>: hosts your application’s databases and their copy, in Frankfurt (Germany), in Pono’s account. If you created the project on your own Neon account, or took its databases back there, they are yours, under your contract with Neon.</li><li><strong>Contabo GmbH</strong> (Germany): hosts Pono’s server, which keeps the database’s encrypted address, the image of the home page and the reported errors.</li><li><strong>Agent37, OpenRouter and the provider of the included model</strong>: receive your project’s code and the captures to check, only if you use the included agent. Agent37 does not name this provider, which may be outside Europe.</li></ul><p>Your site’s host (Netlify or your own server) and your e-mail, payment, error tracking or audience services are chosen and linked by you: they work for you, under their own terms.</p><p>A new sub-processor is announced on this page before it receives any data. You can object by writing to <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'aide',
        title: 'Helping you answer',
        html: '<p>If one of your customers asks to see, correct or delete their data, you do it in your application. If you cannot, write to us: we help you. We also help you document security if an authority asks you.</p>',
      },
      {
        id: 'violation',
        title: 'If data leaks',
        html: '<p>If your application’s data is affected by an incident at Pono or one of its sub-processors, Kete tells you without undue delay after learning of it, with what it knows, so that you can inform the authority and your customers.</p>',
      },
      {
        id: 'duree',
        title: 'How long, and deletion',
        html: '<p>Only one copy of the database is kept: the next one replaces it. If you put the database back, what it replaced is kept until you next go live. Taking the live release offline deletes the site and the copy; the database stays until you delete the project. Deleting the project or your account deletes its databases. To keep your data, download a copy of the databases in SQL, or take them back to your account and leave Pono: it then erases the databases’ address and keeps none of your data. Remember to change their password. The databases’ host may keep a technical history of a few hours.</p><p>A reported error is deleted 30 days after it last happened. The spec that repairs it quotes its message and stays with the project.</p>',
      },
      {
        id: 'preuve',
        title: 'Checking',
        html: '<p>You can ask <a href="mailto:contact@kete.digital">contact@kete.digital</a> for the information showing that this agreement is respected.</p>',
      },
    ],
  },
};
