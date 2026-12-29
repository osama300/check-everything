// The kinds of personal data this tool looks for. Every finding belongs to one of them.
export const DATA_TYPES = ['device', 'keyboard', 'screen', 'microphone', 'camera', 'location', 'contacts', 'calendar', 'photos', 'files', 'keys', 'chats', 'nearby'];

// named = only its name was found in the program's files. This proves too little, so it is shown in the details and never counted
// can  = the program is able to reach this data
// used = this computer recorded that the program used it
// sent = the data was found in what the program sent out
export const LEVELS = ['none', 'named', 'can', 'used', 'sent'];
export const rank = level => LEVELS.indexOf(level);
export const highest = levels => levels.reduce((a, b) => (rank(b) > rank(a) ? b : a), 'none');
