import React from 'react';

interface SafetyPrivacyViewProps {
  lastFieldsSentToModel: string[];
}

export const SafetyPrivacyView: React.FC<SafetyPrivacyViewProps> = ({
  lastFieldsSentToModel,
}) => {
  const pillars = [
    {
      title: '01. Command Safety & Zero Shell Execution',
      summary:
        'No LLM prompt or user string can ever construct a shell command.',
      details: [
        'All system utilities (lscpu, free, lsblk, df, lspci, dmidecode, ip, uname) are invoked via Node execFile with shell: false and static, hardcoded argument arrays.',
        'Virtual filesystem reads (/proc/cpuinfo, /proc/meminfo, /sys/block/*, /sys/class/*) pass through path.resolve confinement against explicit allow-listed base directories.',
        'Every command runs with a sanitized minimal environment and a 3.5-second execution timeout.',
      ],
    },
    {
      title: '02. Root Permissions & Graceful Degradation',
      summary:
        'Tools like dmidecode require root or SMBIOS access, which unprivileged desktops and containers often lack.',
      details: [
        'When dmidecode fails with EACCES/EPERM or is absent, the backend first checks unprivileged /sys/class/dmi/id/* nodes and falls back to /proc/meminfo and free -b for total RAM.',
        'Missing fields (such as physical DIMM slot count or maximum board RAM) remain explicitly null with status "permission_restricted" or "unavailable".',
        'The assistant reports what it verified from /proc and explicitly explains which upgrade details require root privileges.',
      ],
    },
    {
      title: '03. Anti-Hallucination Accuracy Contract',
      summary:
        'SysLens never guesses hardware specifications that were not observed in tool output.',
      details: [
        'Gemini receives structured normalized schemas with explicit null values and warning strings rather than vague prose.',
        'System instructions require calling inspection tools before answering and stating "I don\'t know" or "I cannot verify" whenever a tool reports missing or restricted data.',
        'Every assistant response carries an inspectable Tool Execution Trace showing exact commands, exit codes, and normalized vs raw output.',
      ],
    },
    {
      title: '04. Cross-Distro Portability & Privacy Boundary',
      summary:
        'Raw command execution stays 100% local on the host; only normalized per-turn tool payloads reach the model.',
      details: [
        'Missing binaries (e.g., lspci or dmidecode not installed) degrade automatically to kernel sysfs/procfs parsers without crashing.',
        'Sensitive identifiers such as disk serials are omitted and MAC address middle octets are masked before normalization.',
        'To run completely air-gapped with zero external API calls, the server-side model client can be pointed at a local OpenAI-compatible or Ollama endpoint running on localhost.',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Safety, Permissions &amp; Privacy Architecture
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
          How SysLens inspects Linux hardware safely without arbitrary shell access, handles root-only SMBIOS data, and enforces strict accuracy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {pillars.map((pillar) => (
          <section
            key={pillar.title}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {pillar.title}
            </h2>
            <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
              {pillar.summary}
            </p>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              {pillar.details.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-slate-400 mt-0.5">
                    &bull;
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-2">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Current Session Data Boundary
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Raw command stdout/stderr stays on your local Express server. Only the user question and the normalized tool results requested during the active turn are sent to Gemini:
        </p>
        <div className="font-mono text-xs text-slate-800 dark:text-slate-200 pt-1">
          {lastFieldsSentToModel.length > 0
            ? lastFieldsSentToModel.join(' · ')
            : 'No model request sent yet in this session.'}
        </div>
      </section>
    </div>
  );
};
