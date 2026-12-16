import dotenv from "dotenv";
import connectDB from "./config/db.js";
import Ward from "./models/Ward.js";
import Bed from "./models/Bed.js";

dotenv.config();

const WARDS = [
  { name: "General Ward A", type: "general", floor: 1, dailyRate: 1500, beds: 10, prefix: "G" },
  { name: "Intensive Care Unit", type: "icu", floor: 2, dailyRate: 6000, beds: 6, prefix: "ICU" },
  { name: "Pediatric Ward", type: "pediatric", floor: 1, dailyRate: 1800, beds: 8, prefix: "P" },
  { name: "Maternity Ward", type: "maternity", floor: 2, dailyRate: 2500, beds: 6, prefix: "M" },
  { name: "Private Cabins", type: "private", floor: 3, dailyRate: 4000, beds: 4, prefix: "C" },
];

const run = async () => {
  await connectDB();
  for (const spec of WARDS) {
    let ward = await Ward.findOne({ name: spec.name });
    if (!ward) {
      ward = await Ward.create({ name: spec.name, type: spec.type, floor: spec.floor, dailyRate: spec.dailyRate });
      console.log(`Created ward ${spec.name}`);
    }
    const existing = await Bed.countDocuments({ ward: ward._id });
    for (let i = existing + 1; i <= spec.beds; i++) {
      await Bed.create({ ward: ward._id, label: `${spec.prefix}${String(i).padStart(2, "0")}` });
    }
  }
  console.log("Wards and beds seeded.");
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
