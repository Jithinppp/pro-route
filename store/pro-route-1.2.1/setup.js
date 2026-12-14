const $ = (id) => document.getElementById(id);

const say = (text, bad) => {
  $('status').textContent = text;
  $('status').dataset.bad = bad ? '1' : '0';
};

const outs = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');

async function closeSoon() {
  const tab = await chrome.tabs.getCurrent();
  if (tab) setTimeout(() => chrome.tabs.remove(tab.id), 1200);
}

$('go').addEventListener('click', async () => {
  say('Asking Chrome…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    const list = await outs();
    const named = list.filter((d) => d.label).length;
    say(`Done — ${named} output device(s) available. Closing…`);
    $('go').disabled = true;
    closeSoon();
  } catch (e) {
    say(
      `${e.name}: ${e.message}. If Chrome never showed a prompt, allow Google Chrome under macOS → Privacy & Security → Microphone, then reload this page.`,
      true,
    );
  }
});

(async () => {
  const list = await outs();
  if (list.some((d) => d.deviceId)) {
    say('Already set up. You can close this tab.');
  }
})();
