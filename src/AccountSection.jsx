import { useState, useEffect } from "react";
import { MessageSquare, Bot, Activity, Archive, Server, Hash, KeyRound, Package, VenetianMask, Image as ImageIcon, ImagePlus, Palette, FileText, Film, SquareCode, ShieldCheck, Link2, Receipt } from "lucide-react";
import { useAuth } from "./AuthContext";
import { getAccountSummary, resetAccountData, requestAccountDeletion } from "./api";
import Icon from "./components/Icon";
import PageStyle from "./components/PageStyle";
import { press } from "./press";

// about: the text of About, where it has no page of its own (NeoXA, AcentXE)
export default function AccountSection({ about }) {
  const { user, signOut } = useAuth();
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");

  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    fetchSummary();
  }, []);

  async function fetchSummary() {
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const data = await getAccountSummary();
      setSummary(data);
    } catch (err) {
      setSummaryError(err.message);
    } finally {
      setSummaryLoading(false);
    }
  }

  async function handleReset() {
    if (resetConfirmText !== "RESET") return;
    setResetting(true);
    setActionError("");
    try {
      await resetAccountData();
      setResetDone(true);
      setResetConfirmText("");
      fetchSummary();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteRequest() {
    if (deleteConfirmText !== "DELETE") return;
    setDeleting(true);
    setActionError("");
    try {
      await requestAccountDeletion();
      setDeleteRequested(true);
      setDeleteConfirmText("");
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="settings-body">
      {/* Identity */}
      <div className="acc-section">
        <div className="acc-section-title">Signed in as</div>
        <div className="acc-identity-card">
          <div className="acc-avatar">{user.email?.[0]?.toUpperCase() || "?"}</div>
          <div>
            <div className="acc-email">{user.email}</div>
            <div className="acc-meta">
              Account created {new Date(user.created_at).toLocaleDateString()}
            </div>
          </div>
          <div className="acc-logout-btn" {...press(signOut)}>Log out</div>
        </div>
      </div>

      {/* Data transparency */}
      <div className="acc-section">
        <div className="acc-section-title">What we store, and why</div>
        <div className="acc-transparency-card">
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={MessageSquare} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Your conversations & messages</div>
              <div className="acc-transparency-desc">
                Stored so your chat history persists across devices and sessions. We
                never sell your data and never use it to train our own models. To
                write replies, the text of your messages is sent to third-party AI
                providers — see "AI & search providers" below. When you press Regenerate or
                edit a message, the new version takes the place of the old one. The old one is no longer sent to
                the AI; it stays saved in the chat, behind the small arrows, until you delete the chat. When the AI suggests a
                chart, table or flow for an answer (the second choice under it), the data of that visual and
                the app's check of its numbers against the answer are saved with that answer and deleted
                with it. The visual is drawn in your browser, no extra AI request is made for it, and
                Download saves the file only on your device. With &ldquo;Show the thinking&rdquo; on, our server passes on what the
                AI wrote before its answer. It can repeat text from your messages and files. We don&apos;t save it or write it to our logs, and
                it is gone when you open the chat again.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={SquareCode} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Canvases</div>
              <div className="acc-transparency-desc">
                When you press Open in Canvas, ask the AI to build a page or a Python script, or open a workforce file in a
                canvas, it is stored as a canvas of the chat: its name, its language, and the text of each version with the time and how it was made (opened, edited by you,
                changed by the AI, or brought back). What you type in a canvas is saved to our database by itself, a
                moment after you pause. Your canvas goes to the AI only when you send a request with its name shown in
                the message box, ask about selected lines, or press Ask the AI to fix it. Then your request, that canvas,
                the selected lines and, for a fix, the error message go to Qwen4 35B, through hosts that keep nothing.
                What the AI suggests is kept only in this tab until you press Apply; Discard or closing the tab forgets it. In the
                canvas menu you can choose that AI changes are applied at once. That choice is kept in this browser.
                The rest of the chat, your other canvases and your files are not sent (a canvas opened from a file holds a copy of that file, and
                that copy is sent). Your request and the AI&apos;s
                short note are saved in the chat. We also keep how many canvas requests you made today; Reset data does
                not refill it, and Delete account deletes it. Our server never runs a canvas. Preview runs a page, and Output runs a
                Python script, inside your browser, in a closed frame from a separate address of ours at Cloudflare. That
                address only sends the empty frame: your code goes from this tab to the frame and stays in your browser.
                The first Python run also loads Python itself from our own site. What runs in the frame can't reach your
                account or the internet. Its console, what a script prints and what you type into it are not stored. Before a
                message or a canvas goes to the AI, this browser looks for keys and passwords in it and asks you first. It also
                looks for well-known risky habits in code the AI wrote, and when you copy or download it. Both checks run on your
                device, without AI, and send nothing. They don't find everything, so don't keep passwords or keys in a canvas.
                Workforce files: Open in canvas starts a chat with that workforce attached and puts a copy of the file&apos;s
                text in a canvas. The file changes only when you press Save to file, and Save to workforce adds the canvas
                as a file. Both check the text for secrets and personal numbers first, like an upload. We remember which file
                a canvas belongs to. Deleting the canvas leaves the file, and deleting the file leaves the canvas. Only the newest versions are kept; how many depends on your plan.
                Canvases are deleted with their chat, by Delete canvas, Reset data and Delete account. Incognito chats
                have no canvas. Copy and Download stay on your device.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Bot} size={18} /></span>
            <div>
              <div className="acc-transparency-label">AI & search providers</div>
              <div className="acc-transparency-desc">
                To answer you, your message and recent conversation are sent to an AI
                provider: Groq, or OpenRouter, which passes it to a company that hosts the model (for
                example Qwen4). Requests that go through OpenRouter are limited to hosts that promise
                not to keep your prompts and not to train on them, and one host (Alibaba Cloud) is
                excluded on purpose. That promise is made by those hosts, not by us. Groq is called directly. Our Groq account
                has Zero Data Retention switched on: Groq says it then keeps neither your messages nor the answers, only
                usage numbers. Frontier mode sends your
                message to the Kimi K3.1 Pro model through OpenRouter under the same rule, and a small
                counter of your free Frontier messages is kept. Image creation goes to Black Forest Labs
                (see Images below), and web searches go to Tavily (a question about current events is looked up twice, once in the news).
                Please know: Tavily&apos;s terms allow it to keep what is searched and to use it to train AI models, and we found no way to
                switch that off. So don&apos;t put anything private in a web search. We plan to replace Tavily before the public launch. Pictures you attach for the AI to read go
                only to Qwen4 35B or Kimi K3.1 Pro through OpenRouter, under the same rule, never to Groq (see
                "Pictures you attach" below), and so do the stills of a video (see "Videos you attach"). The text
                of a document you upload goes to the same providers as chat when you ask about it. Each has its own privacy terms. Google
                Gemini is not used. Llama 3.1 8B is the last backup: it answers only when the other AIs can&apos;t, for example because
                they are too busy, and it is simpler than they are. It runs through OpenRouter under the same rule; when no host there
                promises to keep nothing, it isn&apos;t used. OpenRouter itself says it doesn&apos;t store prompts, with two exceptions: it sorts a
                small sample of requests into categories without linking them to an account, and it scans all requests for images of child
                abuse and may keep what it finds. Don't share anything you wouldn't want a third-party AI service to
                process.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Receipt} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Data receipts</div>
              <div className="acc-transparency-desc">
                For everything of yours that goes to an AI, our server writes a receipt before it is sent: the time, which AI got it, the company and,
                if OpenRouter tells us, the host, and whether an answer came. It lists the names of the files whose text was sent, which parts, how
                many characters, and a short fingerprint of each part, which shows later whether the file has changed. Everything else is only
                counted: earlier messages, notes, hidden lines and the files that stayed here. A receipt never holds the text of a message, a
                file or an answer, or the name of a file you left out. A file you leave out later stays in older receipts, because it was already
                sent. Receipts are deleted with their chat, by Reset data and by Delete account. In an incognito chat the receipt is only in the
                open tab. This covers chat answers, questions about a document, web searches (with Tavily, which is listed as a company, not as an
                AI), created files, canvases, checked answers, changes to a repository and pictures (with Black Forest Labs). Receipts of suggested notes
                and groups are only shown, not saved. &ldquo;Everything shared in this chat&rdquo;, at the end of a receipt, adds up all receipts of the chat.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={ShieldCheck} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Checking an answer</div>
              <div className="acc-transparency-desc">
                When you press Check this answer under a web search, only the addresses of the pages it cites (up to 5) go to Tavily,
                which opens them. Your question and the answer are not sent there with them. Then the sentences that name a source
                and the matching passages of those public pages go to Qwen4 35B, through hosts that promise to keep nothing.
                When Qwen4 can&apos;t answer, they go to GPT-OSS 120B at Groq instead, under the same setting as chat (see above). We save the
                marks, the parts of each sentence, the short quotes, which AI compared them and the time with that answer, never the whole page. They are deleted with the chat, by
                Reset data and by Delete account. Nothing is checked unless you press the button. Incognito answers can&apos;t be checked.
              </div>
              <div className="acc-transparency-desc">
                Under an answer from a workforce, the same button compares its sentences with the workforce&apos;s files. The sentences and the
                matching pieces of those files go to Qwen4 35B only, through hosts that promise to keep nothing. Files you left out, files waiting for your
                approval, files the AI may not use and hidden lines are never sent. We save the marks and the quoted lines with that answer. When the AI
                suggests a change to your repository, Qwen4 35B also compares its own description with the changed lines before you see it. That result is not saved.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Link2} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Checking links</div>
              <div className="acc-transparency-desc">
                When you press Check links under an answer, your browser sends only the addresses of its links to our server, which
                opens each page and reads the beginning of it to find its title. It also asks the same site for an address that we
                make up, to see whether the site says &ldquo;found&rdquo; to everything. The sites see a visit from our server, not who you are.
                No AI and no search service gets the links. An address that seems to hold an email address or a key is not opened. We save
                nothing about a check, so the marks are gone when you open the chat again. Nothing is opened unless you press the button.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Activity} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Usage & token counts</div>
              <div className="acc-transparency-desc">
                Which AI provider answered each request, how many tokens it used and, when
                you chose a thinking level above Low, which level (low, mid, high or max), and how many
                pictures (0, 1 or 2; a video counts as 2) the AI read — powers the Usage and Limits screens and your daily
                thinking and picture limits. No message content and no picture is included in this data. A message you stop with the Stop button is still counted,
                because the AI provider had already received it.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Hash} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Daily request counter</div>
              <div className="acc-transparency-desc">
                A single number per day — how many requests you made — is kept so the
                free daily limit can't be dodged by resetting your data. It contains no
                message content and is deleted with your account. The server also keeps short per-minute request counts in its memory only, never in the database; they vanish when the server restarts.
              </div>
            </div>
          </div>
        <div className="acc-transparency-row">
          <span className="acc-transparency-icon"><Icon icon={Activity} size={18} /></span>
          <div>
            <div className="acc-transparency-label">Site visit statistics</div>
            <div className="acc-transparency-desc">
              This site uses Cloudflare Web Analytics to count page visits and measure how fast
              pages load. It does not use cookies and does not follow you across other sites. It
              never receives the text of your messages.
            </div>
          </div>
        </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Server} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Where the app runs</div>
              <div className="acc-transparency-desc">
                Our server runs at Render and our database at Supabase. Everything between your browser and our server
                passes through Cloudflare, which hands it on and protects the app from floods of requests. To do that,
                Cloudflare technically handles the content of each request, such as your messages, and your IP address.
                An address that sends far too many requests in a few seconds is blocked for a short time.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Archive} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Backups</div>
              <div className="acc-transparency-desc">
                About once a week we make a copy of the database, so that your work isn&apos;t lost if something breaks. It
                holds what is stored for you, such as your email address, chats, canvases and workforces. The copy is locked with a
                password before it is saved and is kept outside the cloud. A backup is removed after about 8 weeks, but the newest four are
                always kept, so one can stay longer. What you delete, and a deleted account, is gone from the app at once and stays
                in older backups until those are removed.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={KeyRound} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Login identity</div>
              <div className="acc-transparency-desc">
                Your email (and, for Google sign-in, basic profile info from Google) —
                handled entirely by Supabase Auth. We never see or store your password.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={ShieldCheck} size={18} /></span>
            <div>
              <div className="acc-transparency-label">A connected GitHub repository</div>
              <div className="acc-transparency-desc">
                You sign in at GitHub itself; we never see your GitHub password. With that sign-in we ask GitHub once which
                repositories you and IsahiriAI may both read, then we give the key back and don&apos;t store it. For the
                repository you connect to a workforce we store its name, its number, whether it is private, the branch and the
                version you last looked at, your GitHub user name and number, your &quot;leave out&quot; rules and the names of files you said no to in a chat. This connection can only read
                repositories. The file list shows you names and sizes; a file&apos;s content is only downloaded
                when you approve it, and no AI sees any of its content before that. Approved files are checked and stored like files you upload,
                with their folder and their version on GitHub. Names and contents of files you leave out are not
                stored, unless you write a name as a rule. A file you approve can still mention them, for example a README that lists
                other files, and then the AI reads that mention. New files wait for your approval.
                When you ask something in a chat with this workforce, the AI provider that answers also gets the names and folders of files that still wait for
                your approval, so the AI can ask for the ones it needs; a card in the chat then asks you. It never gets
                names of files you left out or said no to in a chat.
                If you ask for a change to the repository, the AI gets the names of its files it may see. A second AI step (Qwen4, with hosts
                that keep nothing) then gets your message, the task and the whole text of each file it changes, with hidden lines still hidden. The suggested
                change stays in your browser: we don&apos;t store it. Only when you approve it do we send it to GitHub, as a pull request that
                names your GitHub user name. This needs a second GitHub app, IsahiriAI Changes, that you allow yourself. Its key works for that one
                repository and is given back right after. In the chat we keep the answer, the repository&apos;s name, the number of the pull request and how many files it has.
                Disconnect deletes the connection and every file that came from the repository; so do deleting the workforce, Reset data and
                Delete account. To take away the access at GitHub too, uninstall IsahiriAI Exodus, and IsahiriAI Changes if you allowed it, in your GitHub settings.
              </div>
            </div>
          </div>
                    <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Package} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Workforces (instructions, notes & files)</div>
              <div className="acc-transparency-desc">
                Standing instructions and short notes you write in a workforce, stored so they follow
                you across devices. When you attach a workforce to a chat, its text is sent to the AI
                provider along with your messages, like any other message. Obvious secrets (keys,
                passwords, card, ID or phone numbers, emails) are blocked before saving. Incognito
                chats never use a workforce. Workforces are deleted by Reset data and Delete account.
                The "Suggest note" button sends the latest reply to an AI provider; nothing is saved to
                a workforce until you approve it. Files you add to a workforce are stored as their
                full extracted text, once whole (so a canvas can open it) and once cut into parts (so questions can be
                matched), never as the original file. Our server first checks the text for secrets and personal details, with plain
                rules and no AI. If a line looks like one, nothing is saved until you choose: hide the line (we store
                "[line hidden by Exodus]" in its place and how many lines are hidden, never what they said) or leave the file
                out. Files that hold keys by their name, such as .env or credentials.json, are never taken in.
                With "Never send to AI" on a file, the AI gets neither its text nor its name: not in chat, not in the map, not
                in group suggestions, and not from a canvas that belongs to that file. The AI is only told how many files are
                switched off. A canvas of such a file that you save as another file switches that file off too. It does not reach back: what
                an older answer already says about the file stays in that chat and goes along with it. If you delete the
                file, its canvas stays and the AI can work on it again. We store the switch with the file.
                Replacing a file, or saving a canvas to it, replaces both copies and keeps its lines, groups and routes.
                Files from before this change get their whole copy the next time they are saved. The parts that match your question are sent to the AI provider when the
                workforce is attached. Lines you draw between two files are stored as the two file
                references and an optional label. When a question matches one file, matching parts of
                a linked file can be sent too. Lines are blocked from
                carrying secrets or personal numbers, like notes. Lines marked AI are found by the app
                reading the stored text of your files (imports, file names and shared names), with no AI
                call. The chat follows them only if you turn on "Chat may follow AI lines" for that
                workforce (off unless you turn it on) or press Make it mine. Deleting an
                AI line remembers that pair of file references so it does not come back; that memory is
                removed with the file, the workforce, Reset data and Delete account. Groups collect files
                whose names share a pattern (test files, the same first word, or the same extension). They
                are found by the app reading file names, with no AI call, or created by you. A group is
                stored as its pattern, a name and the references of its files. You can also make a hand-picked group by ticking files; it is stored as a name and the references of its files. The AI does not follow groups in chat. The Suggest groups button sends to an AI provider the file names, the first few hundred characters of each file (only if that part holds no secrets or personal numbers), which files are connected and by what kind of link (never the link labels), and the names and file names of your existing groups. It never sends notes, instructions or chat messages. The answer is saved only as a waiting proposal and does nothing until you press Approve. Dismissing a proposal remembers a one-way fingerprint of its file set, so the same set is not offered again. Deleting an AI group remembers its pattern so it does not come back. Groups, proposals and that memory are removed with the workforce, Reset data and Delete account.
                Routes: a route is a chain of files that lines already join. The app finds it itself, with no
                AI call, and stores it only when you pin it, as a name and the references of its files in order.
                Pinning is your permission: a question that matches one file of a pinned route can also send
                matching parts of its other files and the route's name to the AI provider, even over AI lines.
                Learning from use: from the traces saved with your answers (see below) the app counts how often
                a file is cited and which files are used together, shows it in the Files card, and may propose a
                line or a route. The counts are worked out when you open the page, never stored and never sent
                to an AI provider. Dismissing a proposal remembers only the references of its two files. Routes
                and dismissed proposals are removed with their files, the workforce, Reset data and Delete
                account. Your plan (trial or subscriber) and the day it ends are stored with your account because they set how many
                workforces, files, lines and routes you can have, and whether you can use AI. If you used an invitation
                code, we keep which code it was and when. Delete account deletes your plan and removes you from the code.
                Without a running plan you can still read, download and delete everything you have.
                The workforce map: when you ask about the workforce itself (its lines, groups, links or how
                many files it has), or use Ask about this graph (on a phone: map) on the graph page, the AI provider is also sent
                a short map: the file names, which files are linked and by what kind of line, the line labels,
                the names and files of your active groups, and the names and files of your pinned routes. Labels and names that look like secrets or
                personal numbers are left out, and it never holds ids, notes or file text. Other questions
                never send the map, and line labels are sent nowhere else. The trace under an answer ("Used N
                parts from M files") is saved with that reply so it shows again when you reopen the chat:
                which file names and part numbers were sent, how each got in (matched your question, linked
                by a line, on a pinned route and its name), which ones the answer cited and whether the map was sent, but never the text of
                your files. Tapping a part shows its text from the workforce again; it is not copied into the
                chat. The trace is deleted with its chat, Reset data and Delete account. Deleting a workforce
                leaves the trace in older chats (file names and part numbers only), but tapping a part can then
                no longer show its text.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Bot} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Usage limits</div>
              <div className="acc-transparency-desc">
                To keep the app affordable we count how much is used: your AI requests today and your web searches this
                month (up to 50, and 1,000 for everyone together) and your answer checks this month (up to 20). These are numbers only, never what you asked. Text AI
                also has one daily budget for the whole app. When it is used up, no AI answers until midnight UTC. That total holds nobody&apos;s name. Reset data does not refill
                a limit: of today&apos;s use it keeps only the bare numbers. Delete account deletes your numbers. An account
                holds up to 500 chats, 2,000 messages in one chat and 15 MB of saved chats. When something is full, the
                app says so and nothing already saved is deleted.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={ImageIcon} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Images</div>
              <div className="acc-transparency-desc">
                When you press Build prompt, the two notes you typed (what to show and what to leave out) are sent to an
                AI provider, the same providers as chat, to be rewritten into one prompt. When you press Generate,
                only that finished prompt and the picture size are sent to Black Forest Labs (BFL), which makes the
                image. Never sent: your chat messages, workforces, files, name or email. Notes that look like they hold
                secrets or personal numbers are blocked before they leave the server. We do not store your notes,
                prompts or images. The finished picture is held in the server's memory for up to 10 minutes so your
                browser can fetch it, then dropped, so download what you want to keep. Image requests are counted so
                the limits and the spending cap work: your free flex trial count, today's free klein images, and one
                row per image with its tier, time and price but no text. The trial count is kept when you Reset data
                and removed when you delete your account. The per-image rows lose your id on Reset data and on
                deletion. Images are never made in incognito chats. BFL has its own privacy terms.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={ImagePlus} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Pictures you attach for the AI to read</div>
              <div className="acc-transparency-desc">
                Before anything leaves your browser, the picture is redrawn as a new, smaller JPEG (at most
                1568 pixels on its long side), which removes the hidden data a photo carries, such as the camera,
                the date and the GPS location. Only that JPEG is uploaded, without its file name. Our server checks
                it, removes any hidden data again, and holds it in its memory only, for up to 10 minutes, so
                Regenerate can send it again; then it is dropped. It is never written to our database, to disk or to
                our logs. It is sent only to a model that reads pictures (Qwen4 35B or Kimi K3.1 Pro), only through
                OpenRouter hosts that promise not to keep it or train on it. It is never sent to Groq, Black Forest
                Labs, Tavily or anyone else, and it is not part of the history of your later messages. We save only
                how many pictures a message had, so a reopened chat shows "Picture (not stored)". Up to 2 pictures
                per message and 10 a day; past that, the AI answers from your text. Pictures can't be attached in
                incognito chats. The app can't check a picture for personal details the way it checks text, so
                don't send pictures of ID cards, bank cards or passwords. Reset data and Delete account also drop
                any picture still held for you.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Film} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Videos you attach for the AI to read</div>
              <div className="acc-transparency-desc">
                The video never leaves your device. Your browser plays it silently, takes up to 8 stills spread
                across it and redraws each as a new, small JPEG (at most 1024 pixels), like a picture. Only those
                stills are uploaded, with the video's length and the time of each still: never the video, its
                sound, its file name or its hidden data (location, camera). They follow the same path as pictures:
                memory only for up to 10 minutes, only Qwen4 35B or Kimi K3.1 Pro through hosts that keep nothing,
                never stored. The AI is told they are stills with no sound, so it can't hear speech or see what
                happens between them. We save only that a message had a video, so a reopened chat shows "Video
                (not stored)". One video per message, up to 10 minutes long; it counts as 2 of your 10 pictures a
                day. Videos can't be attached in incognito chats.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={FileText} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Documents you upload in a chat</div>
              <div className="acc-transparency-desc">
                PDF, Word, PowerPoint, Excel, text and code files (up to 10 MB). Our server reads the text out of
                the file in its memory and sends only the text back to your browser; it keeps neither the file nor
                the text, and its log records only the kind of file and its length, never the name or the text.
                Files that hold keys by their name, such as .env, never leave your device. Your browser looks for keys and
                passwords in a text or code file before it is sent, and in a PDF or Office file when its text comes back,
                and lets you hide those lines or leave the file out.
                The text stays in your browser for that chat. When you ask about it (a chip such as Summarise, or a
                question you type), the text, or the AI's last answer about it, is sent to the same AI
                providers as chat. The chat saves the document's name and length on its card, and your questions
                and the answers, like other messages. Old .doc, .xls and .ppt files, archives, programs and audio
                are refused before upload.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={VenetianMask} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Incognito chats</div>
              <div className="acc-transparency-desc">
                Never written to our database — they exist only in your browser's
                memory for that session. (The text is still sent to an AI provider to
                get a reply, like any other chat.) Pictures and videos can't be attached and images
                can't be made in incognito chats.
              </div>
            </div>
          </div>
          <div className="acc-transparency-row">
            <span className="acc-transparency-icon"><Icon icon={Palette} size={18} /></span>
            <div>
              <div className="acc-transparency-label">Your look</div>
              <div className="acc-transparency-desc">
                What you choose under Look (aesthetic, background, sliders, text size, spacing and reading width) is kept only in
                this browser and is never sent to us. Reset data and Delete account do not touch it;
                use "Reset to defaults" under Look instead.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Data summary */}
      <div className="acc-section">
        <div className="acc-section-title">Your data, right now</div>
        {summaryLoading && <div className="acc-loading">Loading…</div>}
        {summaryError && <div className="acc-error">{summaryError}</div>}
        {summary && !summaryLoading && (
          <div className="acc-summary-grid">
            <div className="acc-summary-stat">
              <div className="acc-summary-value">{summary.conversation_count}</div>
              <div className="acc-summary-label">Conversations</div>
            </div>
            <div className="acc-summary-stat">
              <div className="acc-summary-value">{summary.message_count}</div>
              <div className="acc-summary-label">Messages</div>
            </div>
            <div className="acc-summary-stat">
              <div className="acc-summary-value">{summary.total_tokens_used.toLocaleString()}</div>
              <div className="acc-summary-label">Tokens used total</div>
            </div>
          </div>
        )}
      </div>

      {actionError && <div className="acc-error" style={{ marginBottom: 16 }}>{actionError}</div>}

      {/* Reset data */}
      <div className="acc-section danger">
        <div className="acc-section-title">Reset data</div>
        <div className="acc-danger-desc">
          Permanently deletes all your conversations, messages, canvases, workforces, notes, files, lines, routes and groups, and detaches
          your usage history from your account. Your account and login stay
          intact — this just wipes the slate clean. Your free Frontier and image trial counters, today's numbers, this month's web search and answer check counts and your plan are kept, so limits can't be dodged.
          Older backups keep a copy until they are removed (see "Backups" above).
        </div>
        {resetDone ? (
          <div className="acc-success">✓ All your data has been reset.</div>
        ) : (
          <div className="acc-confirm-row">
            <input
              className="acc-confirm-input"
              placeholder='Type "RESET" to confirm'
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
            />
            <button
              className="acc-danger-btn"
              disabled={resetConfirmText !== "RESET" || resetting}
              onClick={handleReset}
            >
              {resetting ? "Resetting…" : "Reset all data"}
            </button>
          </div>
        )}
      </div>

      {/* Delete account */}
      <div className="acc-section danger">
        <div className="acc-section-title">Delete account</div>
        <div className="acc-danger-desc">
          Permanently deletes your account and all associated data. This cannot be
          undone. We'll email you a confirmation link — nothing is deleted until you
          click it. Older backups keep a copy until they are removed, usually after about 8 weeks (see "Backups" above).
        </div>
        {deleteRequested ? (
          <div className="acc-success">
            ✓ Check your email — click the link we sent to finish deleting your account.
          </div>
        ) : (
          <div className="acc-confirm-row">
            <input
              className="acc-confirm-input"
              placeholder='Type "DELETE" to confirm'
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <button
              className="acc-danger-btn severe"
              disabled={deleteConfirmText !== "DELETE" || deleting}
              onClick={handleDeleteRequest}
            >
              {deleting ? "Sending…" : "Delete account"}
            </button>
          </div>
        )}
      </div>

      {about && <div className="acc-section"><div className="acc-section-title">About</div>{about}</div>}

      <PageStyle css={`
        .acc-section { margin-bottom: 26px; }
        .acc-section.danger { padding-top: 4px; }

        .acc-section-title {
          font-size: 11px; font-weight: 600; color: var(--text-muted);
          text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;
        }

        .acc-identity-card {
          display: flex; align-items: center; gap: 12px;
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid rgb(var(--accent-rgb) / 0.15);
          border-radius: 12px; padding: 14px 16px;
        }

        .acc-avatar {
          width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0;
          background: radial-gradient(circle at 30% 30%, var(--accent), var(--accent-deep) 70%);
          display: flex; align-items: center; justify-content: center;
          font-family: var(--font-display); font-weight: 700; font-size: 15px;
          color: var(--on-accent);
        }

        .acc-email { font-size: 13px; font-weight: 500; color: var(--text); }
        .acc-meta { font-size: 11px; color: var(--text-muted); margin-top: 2px; }

        .acc-logout-btn {
          margin-left: auto; font-size: 11.5px; color: var(--accent-ink-dim); cursor: pointer;
          padding: 6px 12px; border: 1px solid rgb(var(--accent-rgb) / 0.25); border-radius: 8px;
        }

        .acc-logout-btn:hover { background: rgb(var(--accent-rgb) / 0.1); }

        .acc-transparency-card {
          background: rgb(var(--tint-rgb) / 0.02); border: 1px solid rgb(var(--accent-rgb) / 0.12);
          border-radius: 12px; padding: 6px 16px;
        }

        .acc-transparency-row {
          display: flex; gap: 12px; padding: 14px 0;
          border-bottom: 1px solid rgb(var(--accent-rgb) / 0.08);
        }

        .acc-transparency-row:last-child { border-bottom: none; }

        .acc-transparency-icon { font-size: 16px; flex-shrink: 0; margin-top: 1px; }

        .acc-transparency-label { font-size: 12.5px; font-weight: 600; color: var(--text-soft); margin-bottom: 3px; }
        .acc-transparency-desc { font-size: 11.5px; color: var(--text-muted); line-height: 1.55; }

        .acc-loading, .acc-error { font-size: 12px; color: var(--text-muted); }
        .acc-error { color: var(--accent-ink); }

        .acc-summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }

        .acc-summary-stat {
          background: rgb(var(--accent-rgb) / 0.05); border: 1px solid rgb(var(--accent-rgb) / 0.15);
          border-radius: 12px; padding: 14px; text-align: center;
        }

        .acc-summary-value {
          font-family: var(--font-display); font-size: 20px; font-weight: 700; color: var(--text);
        }

        .acc-summary-label { font-size: 10.5px; color: var(--text-muted); margin-top: 4px; }

        .acc-danger-desc { font-size: 12px; color: var(--text-muted); line-height: 1.6; margin-bottom: 12px; }

        .acc-confirm-row { display: flex; gap: 8px; }

        .acc-confirm-input {
          flex: 1; background: rgb(var(--tint-rgb) / 0.03); border: 1px solid rgb(var(--accent-rgb) / 0.25);
          border-radius: 10px; padding: 10px 14px; color: var(--text); font-size: 12.5px;
          font-family: inherit; outline: none;
        }

        .acc-confirm-input::placeholder { color: var(--text-muted); }

        .acc-danger-btn {
          padding: 10px 18px; border-radius: 10px; border: 1px solid rgb(var(--accent-rgb) / 0.4);
          background: rgb(var(--accent-rgb) / 0.12); color: var(--accent-ink); font-size: 12.5px;
          font-weight: 600; cursor: pointer; font-family: inherit; white-space: nowrap;
        }

        .acc-danger-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .acc-danger-btn:not(:disabled):hover { background: rgb(var(--accent-rgb) / 0.22); }

        .acc-danger-btn.severe {
          background: var(--accent); color: var(--on-accent); border: none;
        }

        .acc-success {
          font-size: 12.5px; color: var(--good); background: rgb(var(--good-rgb) / 0.08);
          border: 1px solid rgb(var(--good-rgb) / 0.3); border-radius: 10px; padding: 12px 14px;
        }
      `} />
    </div>
  );
}