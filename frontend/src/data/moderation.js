export const REASON_TEMPLATES = {
  under_review: [
    {
      label: 'Needs a second look',
      text: 'Flagged during queue review. The report needs a second look before it is shown as corroborated or verified.',
    },
  ],
  verified: [
    {
      label: 'Firsthand confirmation',
      text: 'Reviewed the report and supporting evidence. At least two independent firsthand confirmations match the stated area and time.',
    },
    {
      label: 'Evidence reviewed',
      text: 'Checked the uploaded photo evidence and report details. The image matches the reported location and incident description.',
    },
  ],
  resolved: [
    {
      label: 'Condition cleared',
      text: 'Followed up on this report. The reported condition is no longer present and the incident can be marked resolved.',
    },
    {
      label: 'Confirmed by reporter',
      text: 'The reporter confirmed that the situation has been dealt with. Reviewed the update before marking the report resolved.',
    },
  ],
  removed: [
    {
      label: 'Not a local incident',
      text: 'Removed after review. The content does not describe a current local incident in the stated postcode area.',
    },
    {
      label: 'Private details',
      text: 'Removed after review. The report contains private or identifying details that cannot be shown in the public feed.',
    },
  ],
};
