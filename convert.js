const fs = require('fs');
const key = fs.readFileSync('./collabcorner-forum-firebase-adminsdk-fbsvc-7913446bda.json', 'utf8')
const base64 = Buffer.from(key).toString('base64')
console.log("key",base64)