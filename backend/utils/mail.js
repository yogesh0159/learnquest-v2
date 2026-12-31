// Emails of the server (password link, "your password was changed") through Resend (https://resend.com).  Nothing else is ever sent: no marketing.
// Railway variables:  RESEND_API_KEY   the key from resend.com (never in the repository)
//                     MAIL_FROM        for example  LearnQuest <no-reply@your-domain.com>   (the domain must be verified at Resend)
//                     PUBLIC_URL       https address of this server; not needed on Railway (RAILWAY_PUBLIC_DOMAIN is used)
// Without them the server works as before: the login page then shows the support address instead of the "forgot password" form.
const logger = require("./logger");
const API = process.env.RESEND_API_URL || "https://api.resend.com/emails";          // changed only by the tests

/** The address in the emails. Only from the settings, never from the request: a forged "Host" header must not put another website into a password link. */
function publicUrl() {
  const text = process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "");
  try { const u = new URL(text); return u.protocol === "https:" || ["localhost", "127.0.0.1"].includes(u.hostname) ? u.origin : ""; } catch { return ""; }
}
const mailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM && publicUrl());

const TEXTS = {
  en: { resetSubject: "Your LearnQuest password", reset: (n, link) => `Hello ${n},\n\nopen this link to choose a new password for LearnQuest. It works once and for 30 minutes:\n\n${link}\n\nYou did not ask for this? Then ignore this email; your password stays as it is.\n\nLearnQuest`,
    changedSubject: "Your LearnQuest password was changed", changed: (n, link) => `Hello ${n},\n\nthe password of your LearnQuest account was just changed.\n\nThat was not you? Choose a new password at once here (press "Forgot your password?"):\n${link}\n\nLearnQuest` },
  hi: { resetSubject: "आपका LearnQuest पासवर्ड", reset: (n, link) => `नमस्ते ${n},\n\nLearnQuest का नया पासवर्ड बनाने के लिए यह लिंक खोलें। यह सिर्फ़ एक बार और 30 मिनट तक काम करता है:\n\n${link}\n\nआपने यह नहीं माँगा था? तो इस ईमेल को छोड़ दें, आपका पासवर्ड वही रहेगा।\n\nLearnQuest`,
    changedSubject: "आपका LearnQuest पासवर्ड बदल गया है", changed: (n, link) => `नमस्ते ${n},\n\nआपके LearnQuest अकाउंट का पासवर्ड अभी बदला गया है।\n\nयह आपने नहीं किया? तो तुरंत यहाँ नया पासवर्ड बनाएँ ("पासवर्ड भूल गए?" दबाएँ):\n${link}\n\nLearnQuest` },
  mr: { resetSubject: "तुमचा LearnQuest पासवर्ड", reset: (n, link) => `नमस्कार ${n},\n\nLearnQuest चा नवा पासवर्ड तयार करण्यासाठी ही लिंक उघडा. ती फक्त एकदा आणि 30 मिनिटे चालते:\n\n${link}\n\nतुम्ही हे मागितले नव्हते? मग हा ईमेल सोडून द्या, तुमचा पासवर्ड तोच राहील.\n\nLearnQuest`,
    changedSubject: "तुमचा LearnQuest पासवर्ड बदलला आहे", changed: (n, link) => `नमस्कार ${n},\n\nतुमच्या LearnQuest खात्याचा पासवर्ड आत्ताच बदलला गेला.\n\nहे तुम्ही केले नाही? मग लगेच येथे नवा पासवर्ड तयार करा ("पासवर्ड विसरलात?" दाबा):\n${link}\n\nLearnQuest` },
};

/** Sends one plain-text email. Never throws: a mail problem is logged (without the address) and must not break the request. */
async function send(to, kind, lang, name, path) {
  if (!mailReady()) return false;
  const T = TEXTS[lang] || TEXTS.en;
  try {
    const res = await fetch(API, { method: "POST", signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject: T[`${kind}Subject`], text: T[kind](name, publicUrl() + path) }) });
    if (!res.ok) logger.error({ event: "mail_failed", kind, status: res.status }, "The email service refused an email (key, sender address or daily limit?)");
    return res.ok;
  } catch (err) { logger.error({ event: "mail_failed", kind, err: err.name }, "The email service did not answer"); return false; }
}
module.exports = { mailReady, publicUrl, send, TEXTS };
