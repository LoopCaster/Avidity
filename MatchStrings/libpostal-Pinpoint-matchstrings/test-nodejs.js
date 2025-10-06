// Simple Node.js test to prove it's working
console.log("🎉 Node.js is working!");
console.log("Node.js version:", process.version);
console.log("Current directory:", process.cwd());
console.log("Platform:", process.platform);

// Test basic JavaScript functionality
const testArray = [1, 2, 3, 4, 5];
const doubled = testArray.map(x => x * 2);
console.log("Array doubling test:", doubled);

// Test file system access (Node.js specific)
const fs = require('fs');
console.log("File system module loaded successfully!");

// List files in current directory
const files = fs.readdirSync('.');
console.log("Files in current directory:", files.slice(0, 5)); // Show first 5 files

console.log("✅ All tests passed - Node.js is fully functional!");
