const bcrypt = require("bcryptjs");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question("Masukkan password POKJA: ", async (password) => {
  if (!password || password.length < 8) {
    console.log("Password minimal 8 karakter.");
    rl.close();
    return;
  }

  const hash = await bcrypt.hash(password, 12);

  console.log("\nPassword hash:");
  console.log(hash);

  rl.close();
});