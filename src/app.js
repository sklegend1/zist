// Start of the ready-made program:  zist            runs the island and opens the browser
//                                   zist log ...    reads the record, like "npm run log"
if (process.argv[2] === 'log') {
  process.argv.splice(2, 1);
  import('./log.js');
} else import('./server.js');
