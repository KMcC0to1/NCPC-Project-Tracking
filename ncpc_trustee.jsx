import { useState, useEffect, useRef, useMemo, useCallback } from "react";

/* ── pipe-delimited data loader ── */
function parseProjects(str) {
  return str.split("\n").map(line => {
    const p = line.split("|");
    return {
      id: parseInt(p[0]),
      year: p[1] || "",
      contractor: p[2] || "",
      description: p[3] || "",
      cost: p[4] ? parseFloat(p[4]) : null,
      location: p[5] || "",
      category: p[6] || ""
    };
  });
}

function yearNum(y) {
  if (!y) return 1965;
  if (y.includes("60")) return 1965;
  if (y.includes("70")) return 1975;
  if (y.includes("80")) return 1985;
  if (y.includes("90")) return 1995;
  return parseInt(y) || 2000;
}

function fmtCost(n) {
  if (n == null) return "\u2014";
  return "$" + Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });
}

/* ── storage ── */
async function load(key) {
  try {
    var r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : null;
  } catch (e) {
    return null;
  }
}

async function save(key, val) {
  try {
    await window.storage.set(key, JSON.stringify(val));
  } catch (e) {
    console.error(e);
  }
}

/* ── AI chat ── */
async function askAI(question, projects, vendors) {
  var recent = projects.slice(-60).map(function(p) {
    return "[" + p.year + "] " + p.description +
      " | By: " + (p.contractor || "N/A") +
      " | Cost: " + (p.cost != null ? "$" + p.cost : "N/A") +
      " | " + p.location + " | " + p.category;
  }).join("\n");

  var vendorList = vendors.map(function(v) {
    return v.name + " (" + v.trade + ") " + v.phone;
  }).join("\n");

  var prompt = "You are the NCPC Trustee AI Assistant. You have access to " +
    projects.length + " maintenance projects from the 1960s-2025 and " +
    vendors.length + " contractors.\n\nRecent projects:\n" + recent +
    "\n\nContractors:\n" + vendorList +
    "\n\nAnswer concisely with specific data when available.";

  try {
    var resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: prompt,
        messages: [{ role: "user", content: question }]
      })
    });
    var data = await resp.json();
    if (data.content && data.content.length > 0) {
      return data.content.map(function(b) { return b.text || ""; }).join("");
    }
    return "Sorry, couldn't process that request.";
  } catch (e) {
    return "Error connecting to AI. Please try again.";
  }
}

/* ── Work Calendar ── */
var CALENDAR = [
  { month: "January", tasks: ["Check/update inventory of furniture & equipment (every 3-5 yrs)", "Check trees in church yard and cemetery for pruning needs"] },
  { month: "February", tasks: ["Review contract for grass cutting and leaf raking"] },
  { month: "March", tasks: ["Clean pathway lanterns", "Contract for window washing (MH, CE, Manse)"] },
  { month: "April", tasks: ["Help with flower boxes in Meeting House", "Contact Lee Adams: check AC, replace filters (CE & Manse)", "Contact Schlosser: check AC, replace filters (MH)", "Check cemetery for damaged stones and clean-up"] },
  { month: "May", tasks: ["Clean-up before 'A Day in Old New Castle'"] },
  { month: "June", tasks: ["Help with annual picnic setup", "Fire alarm inspection & battery replacement (every 2 yrs)", "CE Building floors cleaned and waxed (every 2 yrs)", "Check CE Building supply inventory", "Replace thermostat batteries"] },
  { month: "July", tasks: ["Summer maintenance checks"] },
  { month: "August", tasks: ["Summer maintenance completion"] },
  { month: "September", tasks: ["Adopt Coffee Hour schedule", "Elect President & Secretary; assign responsibilities", "Update fire emergency calling list"] },
  { month: "October", tasks: ["Contact Lee Adams: check heaters, replace filters (MH, CE, Manse)", "Schedule cemetery clean-up day"] },
  { month: "November", tasks: ["Schedule clean-up day for first week of December", "Have gutters cleaned", "Review winter snow removal contract"] },
  { month: "December", tasks: ["Place flower boxes in MH windows by first Sunday", "Yard and Meeting House clean-up day", "Spirit of Christmas set-up and take-down"] }
];

/* ── Lifecycle rules ── */
var LIFECYCLE = [
  { keyword: "roof", lifespan: 25, label: "Roof", cat: "Roofing/Gutters", priority: "high" },
  { keyword: "gutter", lifespan: 20, label: "Gutters", cat: "Roofing/Gutters", priority: "medium" },
  { keyword: "furnace", lifespan: 18, label: "Furnace", cat: "HVAC", priority: "high" },
  { keyword: "compressor", lifespan: 12, label: "AC Compressor", cat: "HVAC", priority: "high" },
  { keyword: "paint", lifespan: 8, label: "Painting", cat: "Painting", priority: "medium" },
  { keyword: "water heater", lifespan: 12, label: "Water Heater", cat: "Plumbing", priority: "high" }
];

/* ── Vendor seed data ── */
var SEED_VENDORS = [
  { id: 1, name: "Harry L. Adams, Inc. (Lee)", trade: "HVAC", phone: "302-328-5268", email: "", address: "23 Parkway Cir, New Castle, DE", notes: "Manse/CE/Sanctuary heating" },
  { id: 2, name: "Service Unlimited", trade: "HVAC (AC)", phone: "302-326-2665", email: "", address: "19 Southgate Blvd, New Castle, DE", notes: "AC in Sanctuary" },
  { id: 3, name: "R.A. Chance Plumbing", trade: "Plumbing", phone: "302-324-8200", email: "", address: "11 Fern Court, Newark, DE", notes: "" },
  { id: 4, name: "Clyde Spinelli", trade: "Plumbing", phone: "302-275-2445", email: "", address: "", notes: "" },
  { id: 5, name: "Robert J. Peoples Inc.", trade: "Painting", phone: "302-984-2017", email: "", address: "P.O. Box 65, New Castle, DE", notes: "" },
  { id: 6, name: "Gerber Masonry", trade: "Brick/Pointing", phone: "302-354-1037", email: "pete@gerbermasonry.com", address: "101 Fallon Ave, Wilmington, DE", notes: "" },
  { id: 7, name: "Leeland's Slate Roof Repair", trade: "Roofing/Steeplejack", phone: "302-778-3800", email: "info@leelands.com", address: "P.O. Box 530, Ephrata, PA", notes: "" },
  { id: 8, name: "Thatcher Construction", trade: "Roofer/Construction", phone: "302-322-9186", email: "", address: "116 W 5th St, New Castle, DE", notes: "Bob Thatcher" },
  { id: 9, name: "Stein Tree Service", trade: "Tree Service", phone: "302-478-3511", email: "jeffstein@steintree.com", address: "P.O. Box 367, Rockland, DE", notes: "" },
  { id: 10, name: "Bartlett Tree Service", trade: "Tree Service", phone: "", email: "", address: "", notes: "" },
  { id: 11, name: "Electrical Solutions Inc.", trade: "Electrical", phone: "(302) 994-6252", email: "YourProject@ElectricalSolutionsDE.com", address: "2507 Old Milltown Rd, Wilmington, DE", notes: "" },
  { id: 12, name: "A.J. Anthony Electric", trade: "Electrical", phone: "302-994-4023", email: "ajaelectric1364@gmail.com", address: "5453 Crestline Rd, Wilmington, DE", notes: "Health concerns noted" },
  { id: 13, name: "BFPE Inc.", trade: "Fire/Monitor", phone: "302-527-2373", email: "", address: "155 Commercial Way, Dover, DE", notes: "Acct #BFPE2111, Craig McTeague" },
  { id: 14, name: "Vermin LLC (Bud Holland)", trade: "Rodent Control", phone: "302-378-7797", email: "ermingone50@gmail.com", address: "450 Blackbird Landing Rd, Townsend, DE", notes: "" },
  { id: 15, name: "Ehrlich", trade: "Pest Control", phone: "302-325-2687", email: "", address: "701 Dawson Dr, Newark, DE", notes: "" },
  { id: 16, name: "Forged Creations", trade: "Blacksmith", phone: "302-832-1631", email: "", address: "124 Clinton St, Delaware City, DE", notes: "Kerry Rhoades" },
  { id: 17, name: "Cecil Vault & Memorial", trade: "Cemetery Services", phone: "302-994-3806", email: "", address: "5701 Kirkwood Hwy, Wilmington, DE", notes: "Brass plates" },
  { id: 18, name: "Cooper Wilbert Vault", trade: "Cemetery Services", phone: "(302) 376-1331", email: "", address: "4971 Summit Bridge Rd, Middletown, DE", notes: "Monuments/grave digging" },
  { id: 19, name: "Grafton Piano & Organ", trade: "Piano Tuner", phone: "215-723-6900", email: "", address: "1081 County Line Rd, Souderton, PA", notes: "" },
  { id: 20, name: "Carl Robinson", trade: "Piano Tuner", phone: "302-738-7021", email: "", address: "78 W Cherokee Dr, Newark, DE", notes: "" },
  { id: 21, name: "City Window Cleaning", trade: "Window Cleaning", phone: "302-633-0633", email: "", address: "130b Middleboro Rd, Wilmington, DE", notes: "" },
  { id: 22, name: "Quality Restaurant Svc", trade: "Oven Cleaning", phone: "302-737-0337", email: "", address: "P.O. Box 298, Northeast, MD", notes: "Steve Griffith" },
  { id: 23, name: "Wm. John Hopkins", trade: "Lawn/Snow", phone: "302-547-3463", email: "", address: "P.O. Box 228, St. George's, DE", notes: "" },
  { id: 24, name: "Antonio's Lawn Service", trade: "Weed Control", phone: "302-328-8573", email: "pantonio1@aol.com", address: "8 W 9th St, New Castle, DE", notes: "Cemetery" },
  { id: 25, name: "Emerald Green Lawns", trade: "Weed Control", phone: "302-836-6909", email: "", address: "992 Port Penn Rd, Middletown, DE", notes: "Church grounds" },
  { id: 26, name: "Sound Designs LLC", trade: "Sound System", phone: "610-565-8954", email: "john@sound-designs.com", address: "", notes: "John Dezell" },
  { id: 27, name: "Howard & Dean", trade: "Architectural", phone: "410-885-5176", email: "howardanddean@gmail.com", address: "180 Basil Ave, Chesapeake City, MD", notes: "" },
  { id: 28, name: "ServiceMaster of Newark", trade: "Flood/Disaster", phone: "302-836-5678", email: "", address: "4 Medori Blvd, Wilmington, DE", notes: "" },
  { id: 29, name: "Sovereign Insurance", trade: "Insurance", phone: "800-222-4478", email: "", address: "400 W Lancaster Ave, Devon, PA", notes: "Julie Thomas, Acct Mgr" },
  { id: 30, name: "Nicolas Romero", trade: "Cleaning", phone: "302-345-5229", email: "romero.services@hotmail.com", address: "", notes: "" },
  { id: 31, name: "Cole's Lock & Key", trade: "Locksmith", phone: "302-456-3306", email: "", address: "7 Hunting Ridge Rd, Newark, DE", notes: "Rex Cole - need new locksmith" },
  { id: 32, name: "KDI", trade: "Copier", phone: "800-537-4613", email: "", address: "P.O. Box 1610, Media, PA", notes: "" },
  { id: 33, name: "Old New Castle Electric", trade: "Electrical", phone: "", email: "", address: "", notes: "LED lights 2025" },
  { id: 34, name: "Marlings", trade: "Water Removal", phone: "302-325-1759", email: "Marlingsinc@aol.com", address: "710 Wilmington Road", notes: "" },
  { id: 35, name: "John E. Steele Jr. Inc.", trade: "Construction", phone: "302-376-7200", email: "", address: "1216 Bayview Rd, Middletown, DE", notes: "" },
  { id: 36, name: "Commercial Equipment Svc", trade: "Oven Repair", phone: "302-475-6682", email: "commercialequipmentsvc@verizon.net", address: "P.O. Box 428, Claymont, DE", notes: "" },
  { id: 37, name: "OK Video", trade: "Video System", phone: "302-762-2333", email: "okvideo@gmail.com", address: "406 Philadelphia Pike, Wilmington, DE", notes: "" }
];

/* ── Project data (pipe-delimited) ── */
var PROJECT_DATA = "1|1960's||Painted the interior of the Sanctuary||Meeting House/Sanctuary|Painting\n2|1960's||Sealed the basement floor of the CE Building||CE Building|Flooring\n3|1960's||Painted the office walls in the CE Building||CE Building|Painting\n4|1960's||Painted the front door and shutters of the Manse.||Manse|Painting\n5|1960's||Replaced the oak sill under the front door of the Sanctuary||Meeting House/Sanctuary|General\n6|1960's||Spot painted on the front of the Manse and interior of Sanctuary||Meeting House/Sanctuary|Painting\n7|1960's||Completed renovation of the basement library of CE Building||CE Building|General\n8|1960's||Carpeted the nursery room and upstairs hallway in CE Building||CE Building|Flooring\n9|1960's||Sealed the bricks on outside of the Sanctuary||Meeting House/Sanctuary|Masonry\n10|1960's||Installed screens in Sanctuary windows and CE Building kitchen||Meeting House/Sanctuary|Windows\n11|1970's|Hardy|Installed a new furnace in the Manse|1300|Manse|HVAC\n12|1970's||Replaced the Manse roof|1590|Manse|Roofing/Gutters\n13|1970's||Repaired the Cemetery fence|200|Cemetery|General\n14|1970's||Installed Executone Amplifying system in Sanctuary|1354.75|Meeting House/Sanctuary|Electrical\n15|1970's||Plastered and Painted the Manse Kitchen|613|Manse|Painting\n16|1970's|Bill Cochran|Painted the Manse hallways|810|Manse|Painting\n17|1970's|Buckley|Papered the second floor bathroom in the Manse|448|Manse|Painting\n18|1970's|Carl Steel|Refinished the wood floors in the Manse|872|Manse|Flooring\n19|1970's|William Cochran|Painted the bedrooms and baths in the Manse|623.15|Manse|Painting\n20|1970's||Built brick walk from CE Building to Manse and Strand|||Masonry\n21|1970's||Repaired the Sunshades in the Sanctuary||Meeting House/Sanctuary|General\n22|1970's||New floor tile in kitchen and powder room of Manse|150|Manse|Flooring\n23|1970's||Purchased dehumidifier for CE Building basement library|101.25|CE Building|General\n24|1970's||Installed new floor in second floor bathroom of Manse|150|Manse|Flooring\n25|1970's||Purchased two ranges for CE Building kitchen|682|CE Building|General\n26|1970's||Purchased new refrigerator for CE Building kitchen|350|CE Building|General\n27|1970's||Replaced the hot water heater in the CE Building|215|CE Building|Plumbing\n28|1970's||New baseboard heaters in the Manse bedrooms|350|Manse|HVAC\n29|1970's||Replaced the furnace in the CE Building|1800|CE Building|HVAC\n30|1970's||Installed a new furnace in the Sanctuary|2150|Meeting House/Sanctuary|HVAC\n31|1970's||Repaired the floor in the kitchen of the CE Building||CE Building|Flooring\n32|1970's||Installed new windows in the nursery of the CE Building|750|CE Building|Windows\n33|1970's||Painted outside trim of Sanctuary and CE Building|970|Meeting House/Sanctuary|Painting\n34|1970's||Painted all the shutters|||Painting\n35|1970's||Replaced ceiling tiles in CE Building kitchen||CE Building|General\n36|1970's||Purchased new dishwasher for CE Building kitchen|525|CE Building|General\n37|1970's||Purchased two new folding tables for CE Building|145|CE Building|General\n38|1970's||Installed new linoleum in the kitchen|||Flooring\n39|1970's||Purchased new upright freezer for CE Building kitchen|300|CE Building|General\n40|1970's||Purchased a file cabinet for the office|110||General\n41|1970's||Replaced exhaust fan in CE Building kitchen|175|CE Building|General\n42|1970's||Installed carbon monoxide detector in CE Building||CE Building|Fire/Safety\n43|1970's||Repaired the Manse front porch and steps|200|Manse|General\n44|1970's||Painted the outside of the Manse|1650|Manse|Painting\n45|1970's||Painted the interior of the CE Building|1340|CE Building|Painting\n46|1970's||Purchased chairs, round tables and rectangular tables|||General\n47|1970's||Installed banister on stairs to Sanctuary basement||Meeting House/Sanctuary|General\n48|1970's||Purchased new freezer for CE Building kitchen|300|CE Building|General\n49|1970's||Installed a water fountain in the CE Building||CE Building|Plumbing\n50|1970's||Replaced roof on Sanctuary and CE Building|4800|Meeting House/Sanctuary|Roofing/Gutters\n51|1970's||New storm windows in the CE Building||CE Building|Windows\n52|1970's||Purchased Kelvinator refrigerator for CE Building|296|CE Building|General\n53|1970's||Installed carbon monoxide detector in CE Building||CE Building|Fire/Safety\n54|1970's||Built new front porch for the Manse||Manse|General\n55|1970's||Purchased 40 gallon electric water heater for Manse||Manse|Plumbing\n56|1970's||Purchased new counter-top for CE Building kitchen||CE Building|General\n57|1970's||Purchased new electric water cooler for CE Building||CE Building|General\n58|1970's||Installed fencing around church yard playground||Church Yard|General\n59|1970's||New toilet in the CE Building||CE Building|Plumbing\n60|1970's||Installed a light on the front porch of the Manse||Manse|Electrical\n61|1970's||Replaced a leaded glass window in the Sanctuary||Meeting House/Sanctuary|Windows\n62|1980's||Replaced the kitchen sink in the Manse|310|Manse|Plumbing\n63|1980's||Installed hand railing on CE Building basement stairs|193|CE Building|General\n64|1980's||Replaced the hot water heater in the CE Building|285|CE Building|Plumbing\n65|1980's||Purchased portable lectern for CE Building||CE Building|General\n66|1980's||Purchased new folding chairs for CE Building||CE Building|General\n67|1980's||Installed new phone system in all buildings|||Electrical\n68|1980's||Painted the inside of the CE Building||CE Building|Painting\n69|1980's||Re-caned the pulpit chairs in the Sanctuary|300|Meeting House/Sanctuary|General\n70|1980's||Installed new lighting in CE Building kitchen||CE Building|Electrical\n71|1980's||Replaced the front steps of the Manse||Manse|General\n72|1980's||Replaced the radiator cap in the Sanctuary||Meeting House/Sanctuary|HVAC\n73|1980's|Carl Steel|Refinished pews and window sills in Sanctuary|2400|Meeting House/Sanctuary|General\n74|1980's||Replaced dishwasher in CE Building||CE Building|General\n75|1980's||Installed fire alarm system in CE, Sanctuary and Manse|3130|Meeting House/Sanctuary|Fire/Safety\n76|1980's|Robert J. Peoples|Painted the outside of the Manse|1750|Manse|Painting\n77|1980's||Replaced roof on CE Building (40 year shingle)|4600|CE Building|Roofing/Gutters\n78|1980's||Replaced ceiling tiles in CE Building||CE Building|General\n79|1980's||Made a new sign for the church|250||General\n80|1980's||Installed a new roof on the Manse|2250|Manse|Roofing/Gutters\n81|1980's||Replaced the furnace in the CE Building|1350|CE Building|HVAC\n82|1980's||Purchased a new refrigerator for the kitchen|||General\n83|1980's||Purchased new dishwasher for CE Building kitchen||CE Building|General\n84|1980's||Installed two smoke detectors in CE Building|54.5|CE Building|Fire/Safety\n85|1980's||Replaced broken pane of glass in CE Building||CE Building|Windows\n86|1980's||Replaced the gas grill for church picnic|300||General\n87|1980's||Refinished the hardwood floors in the Manse||Manse|Flooring\n88|1980's||Purchased a Snow Blower|700||General\n89|1980's||Painted the trim on outside of the Sanctuary||Meeting House/Sanctuary|Painting\n90|1980's||Replaced wrought iron fence sections in Cemetery||Cemetery|General\n91|1980's||Replaced carpet in upstairs hallway of CE Building||CE Building|Flooring\n92|1980's||Repainted office and classrooms in CE Building||CE Building|Painting\n93|1980's||Installed new outside light on back of Manse||Manse|Electrical\n94|1980's||Replaced broken window in CE Building||CE Building|Windows\n95|1980's||Replaced the stove in the Manse kitchen||Manse|General\n96|1980's|R.A. Chance Plumbing|Replaced the water heater in the Manse||Manse|Plumbing\n97|1980's||Replaced electric stove in CE Building kitchen|495|CE Building|General\n98|1980's||Installed new intercom in CE Building and Sanctuary||Meeting House/Sanctuary|Electrical\n99|1980's||Replaced the thermostat in the Manse||Manse|HVAC\n100|1980's|William Cochran|Painted the outside of the CE Building|975|CE Building|Painting\n101|1980's|William Cochran|Painted bathrooms and hallway of CE Building|675|CE Building|Painting\n102|1980's||Stripped and refinished hardwood floors in CE Building||CE Building|Flooring\n103|1980's||Purchased new window shades for CE Building||CE Building|Windows\n104|1980's||Purchased new electric range for CE Building kitchen||CE Building|General\n105|1980's||Installed new gutters on the Manse||Manse|Roofing/Gutters\n106|1980's||Replaced wrought iron fence sections in Cemetery||Cemetery|General\n107|1980's|Robert Peoples|Painted trim on outside of Meeting House|49934|Meeting House/Sanctuary|Painting\n108|1990's|McBride Roofing|Replaced the roof on the Manse|3200|Manse|Roofing/Gutters\n109|1990's|Robert J. Peoples|Painted the outside of the Manse|4000|Manse|Painting\n110|1990's|Robert J. Peoples|Painted the Copula at top of Sanctuary|2000|Meeting House/Sanctuary|Painting\n111|1990's|Robert J. Peoples|Painted the trim on outside of Sanctuary|2200|Meeting House/Sanctuary|Painting\n112|1990's|Robert J. Peoples|Painted the trim on outside of CE Building|2000|CE Building|Painting\n113|1990's||Installed new light poles outside Sanctuary||Meeting House/Sanctuary|Electrical\n114|1990's||Installed new light poles in Church Yard||Church Yard|Electrical\n115|1990's||Installed new carpeting in the Sanctuary|7000|Meeting House/Sanctuary|Flooring\n116|1990's||Installed new sound system in Sanctuary||Meeting House/Sanctuary|Electrical\n117|1990's||Purchased new stove for CE Building kitchen||CE Building|General\n118|1990's||Purchased new refrigerator/freezer for CE Building||CE Building|General\n119|1990's|R.A. Chance Plumbing|Replaced bathroom fixtures in CE Building||CE Building|Plumbing\n120|1990's||Repainted the bathrooms in the CE Building||CE Building|Painting\n121|1990's||Repainted walls and trim in Manse Hallway||Manse|Painting\n122|1990's||Rebuilt the rear steps of the Manse||Manse|General\n123|1990's||Purchased a portable sign for the church|||General\n124|1990's||Replaced the front walkway of the Manse||Manse|General\n125|1990's|Carl Steel|Refinished the hardwood floors in the Manse|1200|Manse|Flooring\n126|1990's||Purchased tables and chairs for CE Building (Mity-Lite)|3500|CE Building|General\n127|1990's||Rebuilt basement window wells in CE Building||CE Building|General\n128|1990's||Installed carbon dioxide detector in CE Building||CE Building|Fire/Safety\n129|1990's|Robert J. Peoples|Repainted bathrooms and hallway in CE Building|2000|CE Building|Painting\n130|1990's||Purchased portable fire proof safe|||Fire/Safety\n131|1990's||Replaced exterior light at side entrance of Sanctuary||Meeting House/Sanctuary|Electrical\n132|1990's||Installed new speaker system in Sanctuary||Meeting House/Sanctuary|Electrical\n133|1990's||Replaced the AC unit in the Sanctuary||Meeting House/Sanctuary|HVAC\n134|1990's|Robert J. Peoples|Repainted the interior of the Sanctuary|2800|Meeting House/Sanctuary|Painting\n135|1990's||Purchased new copy machine from KDI|||General\n136|1990's||Built the Memorial Garden||Memorial Garden|General\n137|1990's||Built Handicapped Accessible Ramp for CE Building||CE Building|General\n138|1990's||Built outdoor memorial area in Memorial Garden||Memorial Garden|General\n139|1990's||Installed a new flagpole|||General\n140|1990's||Painted the fence at the Church Yard||Church Yard|Painting\n141|1990's||Installed new gutters on CE Building||CE Building|Roofing/Gutters\n142|1990's||Replaced the slate on the Sanctuary roof||Meeting House/Sanctuary|Roofing/Gutters\n143|1990's||Installed walkway from CE Building to Church Yard|||General\n144|1990's||Installed new lighting in the Sanctuary|7500|Meeting House/Sanctuary|Electrical\n145|1990's||Installed new ceiling fans in the Sanctuary||Meeting House/Sanctuary|Electrical\n146|1990's||Replaced the thermostat in CE Building||CE Building|HVAC\n147|1990's||Purchased new gas grill for Church picnic|||General\n148|1990's||Purchased 2 water cooler/heater for CE Building||CE Building|General\n149|1990's||Installed automatic door opener on CE Building||CE Building|Doors/Locks\n150|1990's|Robert J. Peoples|Painted the interior of the CE Building|3200|CE Building|Painting\n151|1990's||Replaced flooring in CE Building kitchen||CE Building|Flooring\n152|1990's||Replaced bathroom fixtures in CE Building||CE Building|Plumbing\n153|1990's||Replaced bathroom fixtures in the Manse||Manse|Plumbing\n154|1990's|Robert J. Peoples|Painted the outside of the Manse|3600|Manse|Painting\n155|1990's||Replaced windows in CE Building Offices||CE Building|Windows\n156|1990's||Replaced the furnace in the Manse||Manse|HVAC\n157|1990's||Replaced the roof on CE Building|5200|CE Building|Roofing/Gutters\n158|1990's||Replaced the roof on the Manse|3200|Manse|Roofing/Gutters\n159|1990's|Robert J. Peoples|Painted the Sanctuary, CE Building and Manse|4200|Meeting House/Sanctuary|Painting\n160|1990's||Replaced telephone system in all buildings|||Electrical\n161|1990's||Installed computer network in CE Building||CE Building|Electrical\n162|1990's||Replaced the water heater in the Manse||Manse|Plumbing\n163|1990's|Robert J. Peoples|Repainted the interior of the Manse|3200|Manse|Painting\n164|1990's|R.A. Chance|Replaced the water heater in the CE Building||CE Building|Plumbing\n165|1990's|R.A. Chance|Replaced toilet in CE Building first floor||CE Building|Plumbing\n166|1990's||Purchased used Steinway piano for Sanctuary|65000|Meeting House/Sanctuary|Piano/Organ\n167|1990's||Repaired wrought iron fence in Cemetery||Cemetery|General\n168|1990's||Purchased 6 round folding tables (Mity-Lite)||CE Building|General\n169|1990's||Painted interior of CE Building main room||CE Building|Painting\n170|1990's||Purchased new dishwasher for CE Building||CE Building|General\n171|1990's|Kern's Brothers|Fertilized large Silver Maple in Church Yard||Church Yard|Tree/Landscaping\n172|1990's||Installed new Pella Windows in CE Building|2102|CE Building|Windows\n173|1990's||Repaired the Manse front porch||Manse|General\n174|1990's||Replaced the furnace in the Manse|3300|Manse|HVAC\n175|1990's||Installed new door to furnace room in CE Building||CE Building|Doors/Locks\n176|1990's||Repaired back steps of CE Building||CE Building|General\n177|1990's|Kern's Brothers|Trimmed trees and cleared brush in Cemetery||Cemetery|Tree/Landscaping\n178|1990's|First Class Painting|Painted the copula on the Sanctuary||Meeting House/Sanctuary|Painting\n179|1990's|Delaware Brick|Purchased bricks for behind CE Building||CE Building|Masonry\n180|1990's|Newport Builders|Installed storm windows in CE Building||CE Building|Windows\n181|2000|Kern's Brothers|Fertilized Silver Maple in Church yard||Church Yard|Tree/Landscaping\n182|2000|Allied Lock and Safe|Installed crash bars on CE Building doors||CE Building|Doors/Locks\n183|2000|Howard Dean|Made new mahogany doors for CE Building||CE Building|Doors/Locks\n184|2000|GP Industries|Hung new entry doors for CE Building||CE Building|Doors/Locks\n185|2000|Gary Rullo and Sons|Repaired east side soffit on Sanctuary||Meeting House/Sanctuary|General\n186|2000|Kern's Brothers|Repaired roadway with crushed stone on path to Strand||Paths & Grounds|Tree/Landscaping\n187|2000|Allied Lock and Safe|Installed locks on new CE Building doors||CE Building|Doors/Locks\n188|2000|Robert J. Peoples|Painted interior of CE Building and bathrooms||CE Building|Painting\n189|2000|Gary Rullo & Sons|Replaced fascia and installed flashing on Sanctuary|5300|Meeting House/Sanctuary|Roofing/Gutters\n190|2000|Robert J. Peoples|Painted shutters on Sanctuary and CE Building|2346|Meeting House/Sanctuary|Painting\n191|2000||Purchased 6 chafing dishes and 2 coffee urns||CE Building|General\n192|2000|Robert J. Peoples|Painted interior of the Sanctuary||Meeting House/Sanctuary|Painting\n193|2000||Purchased new church sign (Double Sided)|||General\n194|2000|R.A. Chance|Replaced pipes and valve in CE Building|3200|CE Building|Plumbing\n195|2000||Purchased new microwave for CE Building Kitchen||CE Building|General\n196|2000|Robert J. Peoples|Painted outside of CE, MH, Manse and shutters|7300|Meeting House/Sanctuary|Painting\n197|2000||Purchased Copier for CE Building from KDI||CE Building|General\n198|2000||Purchased 4 folding banquet tables (Mity-Lite)||CE Building|General\n199|2000||Replaced the Gas Grill for church picnic|||General\n200|2001|Robert J. Peoples|Painted inside of Meeting House|2840|Meeting House/Sanctuary|Painting\n201|2001|R.A. Chance|Replaced water shut off valves in CE Building|540|CE Building|Plumbing\n202|2001|Robert J. Peoples|Painted kitchen, hallway, classrooms in CE Building||CE Building|Painting\n203|2001||Replaced the toilet in the Manse||Manse|Plumbing\n204|2001||Replaced the refrigerator in the Manse||Manse|General\n205|2001|Carl Robinson|Tuned the Piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n206|2001||Purchased new Printer for CE Building Office||CE Building|General\n207|2001|McBride Roofing|Replaced the Manse roof|2061|Manse|Roofing/Gutters\n208|2001||Replaced exhaust fan in CE Building Kitchen||CE Building|General\n209|2001||Replaced 30 gallon hot water heater in Manse||Manse|Plumbing\n210|2001||Installed new storm door on back of CE Building||CE Building|Doors/Locks\n211|2002||Replaced garbage disposal in the Manse||Manse|Plumbing\n212|2002|Carl Robinson|Tuned the Piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n213|2002||Replaced the back door to the CE Building||CE Building|Doors/Locks\n214|2002||Replaced the water heater in CE Building||CE Building|Plumbing\n215|2002||Purchased new Gas Grill for Church Picnic|||General\n216|2002||Repaired wrought iron fence in cemetery||Cemetery|General\n217|2003|Carl Robinson|Tuned the Piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n218|2003|Kern's Brothers|Trimmed trees in Church Yard and Cemetery||Church Yard|Tree/Landscaping\n219|2003|Thatcher Construction|Installed fence in back of Manse|3100|Manse|General\n220|2003|Thatcher Construction|Replaced gutters on Sanctuary, CE and Manse|3270|Manse|Roofing/Gutters\n221|2003||Sealed cracks in CE Building basement floor||CE Building|Flooring\n222|2003||Installed new fire alarm monitoring (BFPE)||Meeting House/Sanctuary|Fire/Safety\n223|2004|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n224|2004|R.A. Chance Plumbing|Replaced faucets in CE Building bathrooms|2400|CE Building|Plumbing\n225|2004|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n226|2004||Installed new computer in CE Building Office||CE Building|General\n227|2004||Replaced storm door for CE Building front entrance||CE Building|Doors/Locks\n228|2005|Robert J. Peoples|Painted the outside of the Manse|5600|Manse|Painting\n229|2005|A.J. Anthony Electric|Installed outside lights on Meeting House||Meeting House/Sanctuary|Electrical\n230|2005|Stein Tree Service|Trimmed trees in Church yard and Cemetery||Church Yard|Tree/Landscaping\n231|2005|Clyde Spinelli Plumbing|Replaced main drain line in Church Yard|7350||Plumbing\n232|2005|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n233|2005||Installed new phone system in CE Building and Manse||CE Building|Electrical\n234|2005|Thatcher Construction|Replaced fascia board and repaired siding on Manse|1475|Manse|General\n235|2005|Thatcher Construction|Repaired the back porch at the Manse|5400|Manse|General\n236|2005||Replaced light fixture in CE Building Kitchen||CE Building|Electrical\n237|2005||Purchased new coffee maker for CE Building||CE Building|General\n238|2006|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n239|2006|Robert J. Peoples|Painted trim on outside of CE Building|1800|CE Building|Painting\n240|2006|Robert J. Peoples|Painted trim and shutters on Meeting House|2120|Meeting House/Sanctuary|Painting\n241|2006||Replaced 2 panes of glass in CE Building||CE Building|Windows\n242|2006||Replaced a storm window in CE Building||CE Building|Windows\n243|2006||Installed new blinds in CE Building classrooms||CE Building|Windows\n244|2006||Replaced storm door on front of CE Building||CE Building|Doors/Locks\n245|2007|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n246|2007||Replaced fire alarm monitoring battery (BFPE)||Meeting House/Sanctuary|Fire/Safety\n247|2007||Replaced a screen in the Meeting House window||Meeting House/Sanctuary|Windows\n248|2008|Carl Robinson|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n249|2008|Thatcher Construction|Repaired rear entry overhang at CE Building|3100|CE Building|General\n250|2008|Thatcher Construction|Replaced gate to Memorial Garden|675|Memorial Garden|General\n251|2008|Stein Tree Service|Removed dead tree on pathway||Paths & Grounds|Tree/Landscaping\n252|2008|R.A. Chance Plumbing|Replaced hot water heater in CE Building|900|CE Building|Plumbing\n253|2008|Grafton Piano|Tuned the piano in the Sanctuary||Meeting House/Sanctuary|Piano/Organ\n254|2008|Forged Creations|Fabricated new light pole for walkway|1789|Paths & Grounds|Electrical\n255|2008|Forged Creations|Fabricated new gate for Memorial Garden|1350|Memorial Garden|General\n256|2008||Repaired iron grill at Sanctuary entry||Meeting House/Sanctuary|General\n257|2008||Purchased new computer for CE Building Office||CE Building|General\n258|2008|Lee Adams|Repaired the furnace in the Sanctuary|1000|Meeting House/Sanctuary|HVAC\n259|2008|Lee Adams|Replaced the thermostat in the Sanctuary||Meeting House/Sanctuary|HVAC\n260|2008|Lee Adams|Replaced Manse water heater with tankless|3000|Manse|Plumbing\n261|2008||Replaced washer and dryer in the Manse||Manse|General\n262|2008||Installed new light fixture on front of Manse||Manse|Electrical\n263|2008|Forged Creations|Made flower boxes for MH windows|1100|Meeting House/Sanctuary|General\n264|2008||Replaced porch light on front of Manse||Manse|Electrical\n265|2008||Installed automatic light controls outside CE Building||CE Building|Electrical\n266|2008||Installed automatic light controls outside MH||Meeting House/Sanctuary|Electrical\n267|2009|Robert J. Peoples|Painted outside trim on CE Building|3000|CE Building|Painting\n268|2009|Robert J. Peoples|Painted outside of Meeting House|4500|Meeting House/Sanctuary|Painting\n269|2009|Robert J. Peoples|Painted shutters on CE Building and MH|2800|Meeting House/Sanctuary|Painting\n270|2009|R.A. Chance Plumbing|Repaired drain and replaced service pipe in CE|1600|CE Building|Plumbing\n271|2009|Grafton Piano|Tuned Steinway piano in Sanctuary|265|Meeting House/Sanctuary|Piano/Organ\n272|2009|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n273|2009|Leeland's Slate Roofing|Replaced flashing and repointed MH chimney|3820|Meeting House/Sanctuary|Roofing/Gutters\n274|2009|A.J. Anthony Electric|Installed new light fixtures on Church yard poles|3050|Church Yard|Electrical\n275|2009||Installed smoke detector on pathway light pole||Paths & Grounds|Fire/Safety\n276|2009||Replaced 2 wrought iron fence sections in cemetery||Cemetery|General\n277|2009|Lee Adams|Repaired heating system in the Manse||Manse|HVAC\n278|2009|Grafton Piano|Tuned Steinway piano in Sanctuary||Meeting House/Sanctuary|Piano/Organ\n279|2009|Cecil Vault|Installed brass plates - Whiteman and Peden|750|Memorial Garden|General\n280|2009|Gerber Masonry|Repointed brick on east side of Sanctuary|3000|Meeting House/Sanctuary|Masonry\n281|2009||Installed new mailbox for the Manse||Manse|General\n282|2009||Replaced light fixture in CE Building office||CE Building|Electrical\n283|2009|A.J. Anthony Electric|New light outside Sanctuary, repaired Manse light||Meeting House/Sanctuary|Electrical\n284|2009|Vermin LLC|Installed rodent control system in CE Building||CE Building|Pest Control\n285|2009|Forged Creations|Made new gate bracket for Sanctuary entrance||Meeting House/Sanctuary|General\n286|2009||Replaced smoke detectors in the Manse||Manse|Fire/Safety\n287|2009||Replaced the Gas Grill for Church Picnic|||General\n288|2009|Thatcher Construction|Repaired trim on back of Manse||Manse|General\n289|2009||Repaired leaking toilet in the Manse||Manse|Plumbing\n290|2009|Thatcher Construction|Repaired soffit on back of Manse|3000|Manse|General\n291|2010|Grafton Piano|Tuned Steinway piano in Sanctuary|265|Meeting House/Sanctuary|Piano/Organ\n292|2010|Thatcher Construction|New roof on Manse, replaced soffit|11500|Manse|Roofing/Gutters\n293|2010|Thatcher Construction|Replaced lattice/siding on back of Manse|4500|Manse|General\n294|2010|Robert J. Peoples|Painted outside of Manse and front porch|4800|Manse|Painting\n295|2010|Robert J. Peoples|Painted the interior of the Manse|3850|Manse|Painting\n296|2010|R.A. Chance Plumbing|Replaced kitchen faucet in CE Building|255|CE Building|Plumbing\n297|2010||Replaced the Manse kitchen countertop||Manse|General\n298|2010|Forged Creations|Repaired gate latch on Memorial Garden Gate|300|Memorial Garden|General\n299|2010|A.J. Anthony Electric|Rewired the Meeting House|5264|Meeting House/Sanctuary|Electrical\n300|2010|Gerber Masonry|Repointed brick on south side of Sanctuary|3100|Meeting House/Sanctuary|Masonry\n301|2010|Lee Adams|Replaced furnace in CE Building (2 units)|9800|CE Building|HVAC\n302|2010||Installed No Parking sign on CE Building||CE Building|General\n303|2010||Replaced coffee makers in CE Building Kitchen||CE Building|General\n304|2010||Replaced floodlight on front of CE Building||CE Building|Electrical\n305|2010||Replaced the Refrigerator in CE Building||CE Building|General\n306|2010||Replaced smoke detectors in CE Building||CE Building|Fire/Safety\n307|2010||Replaced CO Detectors in CE Building and Manse||CE Building|Fire/Safety\n308|2011|Grafton Piano|Tuned Steinway piano in Sanctuary|285|Meeting House/Sanctuary|Piano/Organ\n309|2011|Robert J. Peoples|Painted outside trim of Meeting House|3300|Meeting House/Sanctuary|Painting\n310|2011|Robert J. Peoples|Painted shutters on Meeting House|1100|Meeting House/Sanctuary|Painting\n311|2011|Robert J. Peoples|Painted outside trim and shutters on CE Building|3600|CE Building|Painting\n312|2011|Gerber Masonry|Repointed bricks on back of Meeting House|2975|Meeting House/Sanctuary|Masonry\n313|2011|Lee Adams|Replaced furnace in Meeting House|6900|Meeting House/Sanctuary|HVAC\n314|2011|Service Unlimited|Replaced AC compressor and condenser in MH|5000|Meeting House/Sanctuary|HVAC\n315|2011||Replaced back yard fence at the Manse||Manse|General\n316|2011||Replaced kitchen faucet in the Manse||Manse|Plumbing\n317|2011||Replaced 4 smoke detectors in the Manse||Manse|Fire/Safety\n318|2011|R.A. Chance Plumbing|Snaked main sewer drain in CE Building|250|CE Building|Plumbing\n319|2011|A.J. Anthony Electric|Repaired CE floodlight, replaced Manse light||CE Building|Electrical\n320|2011|A.J. Anthony Electric|Installed new LED light in Manse bathroom||Manse|Electrical\n321|2011||Replaced the refrigerator in the Manse||Manse|General\n322|2011|Gerber Masonry|Installed memorial stone in Memorial Garden|1893|Memorial Garden|Masonry\n323|2011|Cecil Vault|Installed brass plates - Straughn and Booth||Memorial Garden|General\n324|2011|Lee Adams|Replaced thermostats in CE Building||CE Building|HVAC\n325|2011|Forged Creations|Repaired wrought iron fence in Cemetery|3400|Cemetery|General\n326|2011||Replaced fluorescent lights on first floor of CE||CE Building|Electrical\n327|2011||Replaced light fixture in CE Building stairway||CE Building|Electrical\n328|2011||Purchased Gas Grill for Church Picnic|||General\n329|2011|Lee Adams|Replaced the thermostat in the Manse|300|Manse|HVAC\n330|2011||Replaced 4 CO Detectors in the Manse||Manse|Fire/Safety\n331|2011||Replaced Dryer in the Manse||Manse|General\n332|2012|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n333|2012|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n334|2012|Robert J. Peoples|Painted interior of CE Building|5000|CE Building|Painting\n335|2012|Leeland's Slate Roofing|Repaired MH chimney flashing, replaced slates|1850|Meeting House/Sanctuary|Roofing/Gutters\n336|2012|R.A. Chance Plumbing|Replaced 2nd floor faucet handles in CE|277|CE Building|Plumbing\n337|2012|R.A. Chance Plumbing|Replaced 1st floor bathroom toilet in CE|621|CE Building|Plumbing\n338|2012|Cecil Vault|Memorial Garden Brass Plates: Moore/Ferren/Burris|540|Memorial Garden|General\n339|2012|Lee Adams|Repaired AC condenser in Meeting House||Meeting House/Sanctuary|HVAC\n340|2012||Replaced storm door on front of CE Building||CE Building|Doors/Locks\n341|2012|A.J. Anthony Electric|Installed 200 amp circuit breaker in CE|3600|CE Building|Electrical\n342|2012|A.J. Anthony Electric|Replaced outside lights on front of CE||CE Building|Electrical\n343|2012|Lee Adams|Replaced humidifier in Meeting House|296|Meeting House/Sanctuary|HVAC\n344|2012|Lee Adams|Replaced thermostat in Meeting House|145|Meeting House/Sanctuary|HVAC\n345|2012||Installed trellis on fence at Memorial Garden||Memorial Garden|General\n346|2012||Purchased a folding screen for CE Building||CE Building|General\n347|2012|A.J. Anthony Electric|Repaired electrical on 2nd floor of CE||CE Building|Electrical\n348|2012||Replaced 2 folding tables in CE (Mity-Lite)|680|CE Building|General\n349|2012||Replaced washer and dryer in the Manse||Manse|General\n350|2012||Replaced storm door on side of CE Building||CE Building|Doors/Locks\n351|2012|Howard and Dean|Assessment of Meeting House Copula and Steeple|2500|Meeting House/Sanctuary|General\n352|2012|Thatcher Construction|Repaired eaves and soffits on Manse|2100|Manse|General\n353|2012|BFPE|Fire alarm batteries and monitoring|675|Meeting House/Sanctuary|Fire/Safety\n354|2012|Vermin LLC|Installed rodent control system in Manse||Manse|Pest Control\n355|2012|Lee Adams|Replaced 2nd floor thermostat in CE|175|CE Building|HVAC\n356|2012||Installed railing on outside of CE Building steps||CE Building|General\n357|2012|Thatcher Construction|Repaired outside staircase on back of CE||CE Building|General\n358|2012|Ehrlich Pest Control|Treated Manse and CE Building for termites||CE Building|Pest Control\n359|2012||Installed new screen on back window of CE||CE Building|Windows\n360|2012|Robert J. Peoples|Repainted inside walls and trim in Manse|4225|Manse|Painting\n361|2012||Installed new thermostat for Meeting House||Meeting House/Sanctuary|HVAC\n362|2012||Replaced the flag on the flagpole|||General\n363|2012||Replaced automatic door opener for CE Building|5000|CE Building|Doors/Locks\n364|2013|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n365|2013|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n366|2013|Howard and Dean|Completed architectural assessment of MH||Meeting House/Sanctuary|General\n367|2013|Leeland's Slate Roofing|Repaired copula, replaced weathervane and flag pole|40000|Meeting House/Sanctuary|Roofing/Gutters\n368|2013|Robert J. Peoples|Painted the copula on Meeting House||Meeting House/Sanctuary|Painting\n369|2013|Gerber Masonry|Repaired steps to the Sanctuary|2550|Meeting House/Sanctuary|Masonry\n370|2013|A.J. Anthony Electric|Installed electrical outlet outside MH|175|Meeting House/Sanctuary|Electrical\n371|2013|Lee Adams|Replaced AC compressor in Sanctuary (high-efficiency)|5400|Meeting House/Sanctuary|HVAC\n372|2013|Service Unlimited|Annual AC service on Meeting House|150|Meeting House/Sanctuary|HVAC\n373|2013|Lee Adams|Installed AC drain in Meeting House|225|Meeting House/Sanctuary|HVAC\n374|2013|Cecil Vault|Memorial Garden Brass Plate: Holcomb|180|Memorial Garden|General\n375|2013|Thatcher Construction|Repaired soffit and trim on back of Manse|800|Manse|General\n376|2013|City Window Cleaning|Cleaned windows in MH, CE Building and Manse|936|Meeting House/Sanctuary|Cleaning\n377|2013|Robert J. Peoples|Painted front door of Manse|200|Manse|Painting\n378|2013|R.A. Chance Plumbing|Replaced hot water heater in CE Building|1240|CE Building|Plumbing\n379|2013||Replaced paper towel dispenser in CE Kitchen||CE Building|General\n380|2013|Lee Adams|Fall checkup on heating units||Meeting House/Sanctuary|HVAC\n381|2013|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n382|2013|Quality Restaurant Svc|Cleaned Stove and Oven in CE Kitchen|200|CE Building|Cleaning\n383|2013|BFPE|Fire Alarm Monitoring||Meeting House/Sanctuary|Fire/Safety\n384|2013|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n385|2013||Replaced Coffee Makers in CE Building Kitchen||CE Building|General\n386|2013|Robert J. Peoples|Painted the outside of the Manse|6000|Manse|Painting\n387|2014|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n388|2014|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n389|2014|Gerber Masonry|Repointed brick and replaced foundation bricks on MH|4000|Meeting House/Sanctuary|Masonry\n390|2014||Replaced smoke detectors in CE Building||CE Building|Fire/Safety\n391|2014|Vermin LLC|Rodent control - CE Building and Manse||CE Building|Pest Control\n392|2014|BFPE|Fire Alarm Monitoring||Meeting House/Sanctuary|Fire/Safety\n393|2014|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n394|2014|Lee Adams|Fall checkup on heating units||Meeting House/Sanctuary|HVAC\n395|2014|Robert J. Peoples|Repainted shutters on MH and CE Building||Meeting House/Sanctuary|Painting\n396|2014||Replaced the freezer in CE Building Kitchen||CE Building|General\n397|2014|Lee Adams|Replaced Thermostat in Meeting House|340|Meeting House/Sanctuary|HVAC\n398|2014||Replaced a section of fence in Cemetery|700|Cemetery|General\n399|2014|Quality Restaurant Svc|Cleaned Stove and Oven in CE Kitchen||CE Building|Cleaning\n400|2014||Replaced light fixture on front porch of Manse||Manse|Electrical\n401|2015|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n402|2015|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n403|2015|Robert J. Peoples|Painted outside trim of MH and CE and shutters|6700|Meeting House/Sanctuary|Painting\n404|2015|Robert J. Peoples|Painted front door of Meeting House|300|Meeting House/Sanctuary|Painting\n405|2015|Lee Adams|Fall check on heating units||Meeting House/Sanctuary|HVAC\n406|2015|Leeland's Roofing|Repaired MH chimney flashing, checked slate||Meeting House/Sanctuary|Roofing/Gutters\n407|2015|BFPE|Fire Alarm Monitoring and battery replacement|1725|Meeting House/Sanctuary|Fire/Safety\n408|2015|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n409|2015|Cecil Vault|Memorial Garden Brass Plates: Leasure|180|Memorial Garden|General\n410|2015|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n411|2015|Sound Designs LLC|Installed Wireless Mic for Meeting House|1312|Meeting House/Sanctuary|Electrical\n412|2015|Lee Adams|Replaced thermostat in CE Building||CE Building|HVAC\n413|2015|Robert J. Peoples|Painted front door and shutters of Manse|1800|Manse|Painting\n414|2015||Replaced refrigerator in CE Building Kitchen||CE Building|General\n415|2015||Replaced batteries in CO Detectors||Meeting House/Sanctuary|Fire/Safety\n416|2016|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n417|2016|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n418|2016|City Window Cleaning|Cleaned windows in MH, CE Building and Manse|936|Meeting House/Sanctuary|Cleaning\n419|2016|A.J. Anthony Electric|Replaced outside lights on MH and CE Building||Meeting House/Sanctuary|Electrical\n420|2016|Lee Adams|Replaced AC motor in Meeting House|2900|Meeting House/Sanctuary|HVAC\n421|2016|Lee Adams|Fall check on heating units||Meeting House/Sanctuary|HVAC\n422|2016|Service Unlimited|Annual AC service on Meeting House|172|Meeting House/Sanctuary|HVAC\n423|2016|Robert J. Peoples|Painted the outside of the Manse|6500|Manse|Painting\n424|2016|Robert J. Peoples|Painted front door on CE Building|675|CE Building|Painting\n425|2016|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n426|2016|BFPE|Fire Alarm Monitoring|4011|Meeting House/Sanctuary|Fire/Safety\n427|2016|Cecil Vault|Memorial Garden Brass Plates: Leasure and Wright|500|Memorial Garden|General\n428|2016|Quality Restaurant Svc|Cleaned Stove and Oven in CE Kitchen||CE Building|Cleaning\n429|2016|Lee Adams|Replaced AC capacitor, checked refrigerant in MH|5000|Meeting House/Sanctuary|HVAC\n430|2016|Lee Adams|Replaced 2 thermostats in CE Building|1000|CE Building|HVAC\n431|2017|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n432|2017|Carl Robinson|Tuned Baldwin piano in CE Building||CE Building|Piano/Organ\n433|2017|Lee Adams|Replaced 2nd floor thermostat in CE||CE Building|HVAC\n434|2017|Lee Adams|Replaced the Furnace in the Manse|10500|Manse|HVAC\n435|2017|Robert J. Peoples|Painted trim, shutters and doors on MH and CE|6600|Meeting House/Sanctuary|Painting\n436|2017|Gerber Masonry|Repaired steps and repointed bricks on MH|5925|Meeting House/Sanctuary|Masonry\n437|2017|A.J. Anthony Electric|Replaced electrical panel in Meeting House|2550|Meeting House/Sanctuary|Electrical\n438|2017|BFPE|Fire Alarm Monitoring|900|Meeting House/Sanctuary|Fire/Safety\n439|2017|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n440|2017|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n441|2017||Installed automatic light control on MH||Meeting House/Sanctuary|Electrical\n442|2017|Service Unlimited|Replaced AC compressor in Meeting House|14046|Meeting House/Sanctuary|HVAC\n443|2017|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n444|2017|Thatcher Construction|Repaired siding on Manse and gutter on CE|1650|Manse|Roofing/Gutters\n445|2017|Quality Restaurant Svc|Cleaned Stove and Oven in CE Kitchen||CE Building|Cleaning\n446|2017||Replaced Dishwasher in CE Building Kitchen||CE Building|General\n447|2017|Cecil Vault|Memorial Garden Brass Plates: Whitman and Finlaw|500|Memorial Garden|General\n448|2017|Forged Creations|Welded the Cemetery gate||Cemetery|General\n449|2017|Lee Adams|Replaced AC capacitor, checked refrigerant in CE|5400|CE Building|HVAC\n450|2017|Leeland's Roofing|Repaired MH chimney flashing, checked slate||Meeting House/Sanctuary|Roofing/Gutters\n451|2017||Purchased gas grill for church picnic|||General\n452|2018|Cecil Vault|Memorial Garden Brass Plates: Hanna and Moore|500|Memorial Garden|General\n453|2018|R.A. Chance Plumbing|Replaced hot water heater in CE Building|1340|CE Building|Plumbing\n454|2018|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n455|2018|BFPE|Fire Alarm Battery Replacement and Monitoring|1784|Meeting House/Sanctuary|Fire/Safety\n456|2018|Robert J. Peoples|Painted the outside of the Manse|6350|Manse|Painting\n457|2018|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n458|2018|Service Unlimited|Annual AC Service on Meeting House|315|Meeting House/Sanctuary|HVAC\n459|2018|Lee Adams|Replaced AC unit in CE (High Efficiency)|4000|CE Building|HVAC\n460|2019|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n461|2019|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n462|2019|Robert J. Peoples|Painted shutters, doors and trim on MH and CE|6600|Meeting House/Sanctuary|Painting\n463|2019|Gerber Masonry|Repaired steps, walkway and repointed bricks on MH|6750|Meeting House/Sanctuary|Masonry\n464|2019|BFPE|Fire Alarm Battery Replacement and Monitoring||Meeting House/Sanctuary|Fire/Safety\n465|2019|Lee Adams|Replaced AC capacitor in Meeting House||Meeting House/Sanctuary|HVAC\n466|2019|Lee Adams|Replaced AC filter in Meeting House||Meeting House/Sanctuary|HVAC\n467|2019|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n468|2019|A.J. Anthony Electric|Installed new outlet in Meeting House|250|Meeting House/Sanctuary|Electrical\n469|2019|Service Unlimited|Annual AC service on Meeting House|334|Meeting House/Sanctuary|HVAC\n470|2019|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n471|2019|Thatcher Construction|Repaired siding and soffit on the Manse|2500|Manse|General\n472|2019|Lee Adams|Replaced thermostat on first floor of CE|200|CE Building|HVAC\n473|2019|Sound Designs LLC|Replaced wireless mic battery in MH||Meeting House/Sanctuary|Electrical\n474|2019|Quality Restaurant Svc|Cleaned Stove and Oven in CE Kitchen|200|CE Building|Cleaning\n475|2019|Lee Adams|Replaced section of heating duct in CE||CE Building|HVAC\n476|2019|Lee Adams|Replaced thermostat in Meeting House|200|Meeting House/Sanctuary|HVAC\n477|2019||Replaced refrigerator in CE Building Kitchen||CE Building|General\n478|2019|Robert J. Peoples|Painted front door of Manse|200|Manse|Painting\n479|2019|Leeland's Roofing|Repaired slate and flashing on MH roof|3800|Meeting House/Sanctuary|Roofing/Gutters\n480|2019|Forged Creations|Repaired the Cemetery gate||Cemetery|General\n481|2019|Cecil Vault|Memorial Garden Brass Plates: Crispin|200|Memorial Garden|General\n482|2019|R.A. Chance Plumbing|Replaced first floor toilet in CE|500|CE Building|Plumbing\n483|2019|Thatcher Construction|Repaired lattice on back of Manse||Manse|General\n484|2019|Lee Adams|Replaced exhaust fan motor on CE furnace|8000|CE Building|HVAC\n485|2021|Grafton Piano|Tuned Steinway piano in Sanctuary|350|Meeting House/Sanctuary|Piano/Organ\n486|2021|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n487|2021|Lee Adams|Replaced thermostat in Manse||Manse|HVAC\n488|2021|BFPE|Fire Alarm Battery Replacement and Monitoring|2356|Meeting House/Sanctuary|Fire/Safety\n489|2021|Cecil Vault|Memorial Garden Brass Plates: Gehrmann|200|Memorial Garden|General\n490|2021|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n491|2021||Purchased new computer for CE Building Office||CE Building|General\n492|2021|Robert J. Peoples|Painted shutters, trim and front door on MH|3300|Meeting House/Sanctuary|Painting\n493|2022|Grafton Piano|Tuned Steinway piano in Sanctuary|300|Meeting House/Sanctuary|Piano/Organ\n494|2022|Service Unlimited|Replaced AC Compressor and Condenser in MH|8100|Meeting House/Sanctuary|HVAC\n495|2022|Forged Creations|Repaired lamp posts on the pathway|1200|Paths & Grounds|Electrical\n496|2022|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n497|2022|Lee Adams|Replaced thermostat in Meeting House|245|Meeting House/Sanctuary|HVAC\n498|2022|Robert J. Peoples|Painted the outside of the Manse||Manse|Painting\n499|2022|BFPE|Fire Alarm Battery Replacement and Monitoring||Meeting House/Sanctuary|Fire/Safety\n500|2022|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n501|2022|Cecil Vault|Memorial Garden Brass Plates: Whiteman|200|Memorial Garden|General\n502|2022|Lee Adams|Replaced 2nd floor thermostat in CE|200|CE Building|HVAC\n503|2022|R.A. Chance Plumbing|Replaced first floor toilet in CE|1200|CE Building|Plumbing\n504|2022|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n505|2022|Thatcher Construction|Repaired eaves, roof section on Manse and MH chimney|3500|Manse|Roofing/Gutters\n506|2023|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n507|2023|Robert J. Peoples|Painted shutters, trim and doors on MH and CE|8400|Meeting House/Sanctuary|Painting\n508|2023|Lee Adams|Replaced AC capacitor in CE Building|200|CE Building|HVAC\n509|2023|BFPE|Fire Alarm Battery Replacement and Monitoring||Meeting House/Sanctuary|Fire/Safety\n510|2023|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n511|2023|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n512|2023|Cecil Vault|Memorial Garden Brass Plate: Sayers|200|Memorial Garden|General\n513|2023|Gerber Masonry|Repointed bricks on north side of MH|5600|Meeting House/Sanctuary|Masonry\n514|2023|Quality Restaurant Svc|Cleaned stove and oven in CE Kitchen||CE Building|Cleaning\n515|2023||Purchased new dishwasher for CE Kitchen||CE Building|General\n516|2023|Thatcher Construction|Repaired rain gutter and fascia on CE|1000|CE Building|Roofing/Gutters\n517|2024|Grafton Piano|Tuned Steinway piano in Sanctuary|350|Meeting House/Sanctuary|Piano/Organ\n518|2024|Lee Adams|Fall check, replaced filters||Meeting House/Sanctuary|HVAC\n519|2024|R.A. Chance Plumbing|Repaired faucet in 2nd floor CE bathroom|285|CE Building|Plumbing\n520|2024|Robert J. Peoples|Painted outside of Manse and front door|8500|Manse|Painting\n521|2024|BFPE|Fire Alarm Monitoring and Battery Replacement|2082|Meeting House/Sanctuary|Fire/Safety\n522|2024|Vermin LLC|Rodent Control - CE Building and Manse||CE Building|Pest Control\n523|2024|Forged Creations|Repaired and painted lamp posts on pathway|7500|Paths & Grounds|Electrical\n524|2024|Electrical Solutions|Installed new LED exterior lights on MH|3750|Meeting House/Sanctuary|Electrical\n525|2024|Lee Adams|Replaced 2nd floor thermostat in CE|200|CE Building|HVAC\n526|2024|Cecil Vault|Memorial Garden Brass Plate: Krapf|200|Memorial Garden|General\n527|2024|Leeland's Roofing|Repaired MH chimney flashing and replaced slates|4900|Meeting House/Sanctuary|Roofing/Gutters\n528|2024|Thatcher Construction|Repaired rain gutter and fascia on CE|1250|CE Building|Roofing/Gutters\n529|2024|City Window Cleaning|Cleaned windows in MH, CE Building and Manse||Meeting House/Sanctuary|Cleaning\n530|2024|Gerber Masonry|Repointed bricks on south side of MH|4000|Meeting House/Sanctuary|Masonry\n531|2024|Service Unlimited|Annual AC Service on Meeting House||Meeting House/Sanctuary|HVAC\n532|2024|Quality Restaurant Svc|Cleaned Stove and Oven in CE Building||CE Building|Cleaning\n533|2024|Lee Adams|Replaced thermostats in CE Building|641|CE Building|HVAC\n534|2024|Rob Stafford|Repaired 2nd Street lamp post|550|Paths & Grounds|Electrical\n535|2024|Lee Adams|Replaced furnace exhaust motor in CE|1800|CE Building|HVAC\n536|2025|Best Buy|Purchase large screen TV and mount for CE|854|CE Building|General\n537|2025|Bartlett|Tree and ivy work in cemetery|2626|Cemetery|Tree/Landscaping\n538|2025|Old New Castle Electric|LED lights in Manse kitchen and patio|256|Manse|Electrical";

/* ════════════════════════════════════════════════════════════
   MAIN APP COMPONENT
   ════════════════════════════════════════════════════════════ */
export default function App() {
  var [data, setData] = useState(null);
  var [loading, setLoading] = useState(true);
  var [tab, setTab] = useState("dashboard");
  var [search, setSearch] = useState("");
  var [filterYear, setFilterYear] = useState("");
  var [filterLoc, setFilterLoc] = useState("");
  var [filterCat, setFilterCat] = useState("");
  var [sortCol, setSortCol] = useState("year");
  var [sortDir, setSortDir] = useState("desc");
  var [editProject, setEditProject] = useState(null);
  var [showAddProject, setShowAddProject] = useState(false);
  var [editVendor, setEditVendor] = useState(null);
  var [showAddVendor, setShowAddVendor] = useState(false);
  var [vendorSearch, setVendorSearch] = useState("");
  var [chatMsgs, setChatMsgs] = useState([{
    role: "assistant",
    content: "Hello! I'm the NCPC Trustee Assistant with your complete maintenance history (538 projects, 1960s-2025) and 37 contractors.\n\nTry asking:\n\u2022 How much have we spent on HVAC?\n\u2022 When was the MH roof last repaired?\n\u2022 Who is our plumber?\n\u2022 What's coming due for replacement?"
  }]);
  var [chatInput, setChatInput] = useState("");
  var [chatBusy, setChatBusy] = useState(false);
  var [calView, setCalView] = useState("upcoming");
  var [calChecked, setCalChecked] = useState({});
  var chatRef = useRef(null);

  // Initialize
  useEffect(function() {
    (async function() {
      var stored = await load("ncpc3");
      if (stored) {
        setData(stored);
      } else {
        var d = {
          projects: parseProjects(PROJECT_DATA),
          vendors: SEED_VENDORS
        };
        setData(d);
        await save("ncpc3", d);
      }
      var cc = await load("ncpc3-cal");
      if (cc) setCalChecked(cc);
      setLoading(false);
    })();
  }, []);

  useEffect(function() {
    if (data) save("ncpc3", data);
  }, [data]);

  useEffect(function() {
    save("ncpc3-cal", calChecked);
  }, [calChecked]);

  useEffect(function() {
    if (chatRef.current) chatRef.current.scrollIntoView({ behavior: "smooth" });
  }, [chatMsgs]);

  // Derived
  var projects = data ? data.projects : [];
  var vendors = data ? data.vendors : [];
  var totalSpent = projects.reduce(function(s, p) { return s + (p.cost || 0); }, 0);

  var allYears = useMemo(function() {
    var s = new Set(projects.map(function(p) { return p.year; }));
    return Array.from(s).sort(function(a, b) { return yearNum(a) - yearNum(b); });
  }, [projects]);

  var allLocations = useMemo(function() {
    var s = new Set(projects.map(function(p) { return p.location; }).filter(Boolean));
    return Array.from(s).sort();
  }, [projects]);

  var allCategories = useMemo(function() {
    var s = new Set(projects.map(function(p) { return p.category; }));
    return Array.from(s).sort();
  }, [projects]);

  // Filtered & sorted projects
  var filtered = useMemo(function() {
    var list = projects.slice();
    if (search) {
      var s = search.toLowerCase();
      list = list.filter(function(p) {
        return (p.description + p.contractor + p.location + p.category + p.year).toLowerCase().indexOf(s) >= 0;
      });
    }
    if (filterYear) list = list.filter(function(p) { return p.year === filterYear; });
    if (filterLoc) list = list.filter(function(p) { return p.location === filterLoc; });
    if (filterCat) list = list.filter(function(p) { return p.category === filterCat; });
    list.sort(function(a, b) {
      var va = a[sortCol], vb = b[sortCol];
      if (sortCol === "year") { va = yearNum(va); vb = yearNum(vb); }
      if (sortCol === "cost") { va = va || 0; vb = vb || 0; }
      if (typeof va === "string") va = va.toLowerCase();
      if (typeof vb === "string") vb = vb.toLowerCase();
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return list;
  }, [projects, search, filterYear, filterLoc, filterCat, sortCol, sortDir]);

  // Lifecycle warnings
  var warnings = useMemo(function() {
    var w = [];
    LIFECYCLE.forEach(function(rule) {
      var matching = projects.filter(function(p) {
        return p.description.toLowerCase().indexOf(rule.keyword) >= 0;
      });
      var byLoc = {};
      matching.forEach(function(p) {
        var loc = p.location || "General";
        if (!byLoc[loc] || yearNum(p.year) > yearNum(byLoc[loc].year)) {
          byLoc[loc] = p;
        }
      });
      Object.keys(byLoc).forEach(function(loc) {
        var p = byLoc[loc];
        var age = 2025 - yearNum(p.year);
        var remaining = rule.lifespan - age;
        if (remaining <= 3) {
          w.push({
            label: rule.label, location: loc, lastDone: p.year,
            age: age, lifespan: rule.lifespan, remaining: remaining,
            contractor: p.contractor, cost: p.cost,
            description: p.description
          });
        }
      });
    });
    return w.sort(function(a, b) { return a.remaining - b.remaining; });
  }, [projects]);

  // Budget data
  var budgetByYear = useMemo(function() {
    var obj = {};
    projects.forEach(function(p) {
      if (!obj[p.year]) obj[p.year] = 0;
      obj[p.year] += (p.cost || 0);
    });
    return obj;
  }, [projects]);

  var budgetByCat = useMemo(function() {
    var obj = {};
    projects.forEach(function(p) {
      if (!obj[p.category]) obj[p.category] = { total: 0, count: 0 };
      obj[p.category].total += (p.cost || 0);
      obj[p.category].count++;
    });
    return obj;
  }, [projects]);

  // Handlers
  function handleSort(col) {
    if (sortCol === col) setSortDir(function(d) { return d === "asc" ? "desc" : "asc"; });
    else { setSortCol(col); setSortDir("asc"); }
  }

  function saveProject(form) {
    setData(function(d) {
      var ps = d.projects.slice();
      if (form.id) {
        var idx = ps.findIndex(function(p) { return p.id === form.id; });
        if (idx >= 0) ps[idx] = form;
      } else {
        form.id = Math.max.apply(null, [0].concat(ps.map(function(p) { return p.id; }))) + 1;
        ps.push(form);
      }
      return { projects: ps, vendors: d.vendors };
    });
    setEditProject(null);
    setShowAddProject(false);
  }

  function saveVendor(form) {
    setData(function(d) {
      var vs = d.vendors.slice();
      if (form.id) {
        var idx = vs.findIndex(function(v) { return v.id === form.id; });
        if (idx >= 0) vs[idx] = form;
      } else {
        form.id = Math.max.apply(null, [0].concat(vs.map(function(v) { return v.id; }))) + 1;
        vs.push(form);
      }
      return { projects: d.projects, vendors: vs };
    });
    setEditVendor(null);
    setShowAddVendor(false);
  }

  async function handleChat() {
    if (!chatInput.trim() || chatBusy) return;
    var q = chatInput.trim();
    setChatInput("");
    setChatMsgs(function(m) { return m.concat([{ role: "user", content: q }]); });
    setChatBusy(true);
    var answer = await askAI(q, projects, vendors);
    setChatMsgs(function(m) { return m.concat([{ role: "assistant", content: answer }]); });
    setChatBusy(false);
  }

  function resetData() {
    var d = { projects: parseProjects(PROJECT_DATA), vendors: SEED_VENDORS };
    setData(d);
    setCalChecked({});
  }

  // Calendar
  var months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var currentMonth = new Date().toLocaleString("en-US", { month: "long" });
  var currentIdx = months.indexOf(currentMonth);

  if (loading) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "Georgia, serif", fontSize: 20, color: "#1a2f4b" }}>Loading NCPC Trustee Manager...</div>;
  }

  var navy = "#1a2f4b";
  var gold = "#c4973b";

  // Styles
  var tabStyle = function(active) {
    return {
      padding: "10px 16px", border: "none", cursor: "pointer",
      fontSize: 13, fontWeight: active ? 700 : 500,
      fontFamily: "Georgia, serif",
      color: active ? navy : "#64748b",
      background: active ? "#fff" : "transparent",
      borderBottom: active ? "3px solid " + gold : "3px solid transparent"
    };
  };

  var cardStyle = { background: "#fff", borderRadius: 10, padding: 20, border: "1px solid #e2e8f0" };
  var inputStyle = { width: "100%", padding: "8px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, fontFamily: "system-ui", boxSizing: "border-box" };

  return (
    <div style={{ fontFamily: "'DM Sans', system-ui, sans-serif", minHeight: "100vh", background: "#faf8f4", color: "#1e293b" }}>
      {/* Header */}
      <div style={{ background: "linear-gradient(135deg, #1a2f4b 0%, #2d5a87 100%)", padding: "20px 24px", color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div>
            <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.15em", opacity: 0.6 }}>New Castle Presbyterian Church</div>
            <h1 style={{ margin: 0, fontFamily: "Georgia, serif", fontSize: 22, fontWeight: 400 }}>Trustee Project Manager</h1>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={function() { setShowAddProject(true); }} style={{ padding: "8px 16px", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 6, background: "rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", fontSize: 12 }}>+ Project</button>
            <button onClick={function() { setShowAddVendor(true); }} style={{ padding: "8px 16px", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 6, background: "rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", fontSize: 12 }}>+ Contractor</button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", display: "flex", paddingLeft: 16, gap: 2, overflowX: "auto" }}>
        {["dashboard", "projects", "contractors", "calendar", "budget", "chat"].map(function(t) {
          var labels = { dashboard: "Dashboard", projects: "Projects", contractors: "Contractors", calendar: "Calendar", budget: "Budget & Flags", chat: "AI Assistant" };
          return <button key={t} onClick={function() { setTab(t); }} style={tabStyle(tab === t)}>{labels[t]}</button>;
        })}
      </div>

      <div style={{ padding: "20px 24px", maxWidth: 1100, margin: "0 auto" }}>

        {/* DASHBOARD */}
        {tab === "dashboard" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 20 }}>
              {[
                { l: "Projects", v: projects.length, c: navy },
                { l: "Total Spent", v: fmtCost(totalSpent), c: gold },
                { l: "Contractors", v: vendors.length, c: "#6366f1" },
                { l: "Red Flags", v: warnings.filter(function(w) { return w.remaining <= 0; }).length, c: "#dc2626" }
              ].map(function(item, i) {
                return <div key={i} style={cardStyle}><div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", color: "#64748b" }}>{item.l}</div><div style={{ fontSize: 24, fontWeight: 700, color: item.c, fontFamily: "monospace", marginTop: 4 }}>{item.v}</div></div>;
              })}
            </div>
            {warnings.length > 0 && (
              <div style={{ ...cardStyle, marginBottom: 20, borderLeft: "4px solid #dc2626" }}>
                <h3 style={{ margin: "0 0 12px", fontFamily: "Georgia", fontSize: 16, color: "#dc2626" }}>Lifecycle Warnings</h3>
                {warnings.slice(0, 5).map(function(w, i) {
                  var color = w.remaining <= 0 ? "#dc2626" : w.remaining <= 1 ? "#f59e0b" : "#3b82f6";
                  var label = w.remaining <= 0 ? "OVERDUE" : w.remaining <= 1 ? "DUE SOON" : "~" + w.remaining + " yrs";
                  return <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{w.label} - {w.location}</span>
                      <span style={{ fontSize: 10, fontWeight: 600, color: color, background: color + "18", padding: "2px 8px", borderRadius: 99 }}>{label}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Last: {w.lastDone} ({w.age}yr ago) | Lifespan: {w.lifespan}yr{w.contractor ? " | " + w.contractor : ""}</div>
                  </div>;
                })}
              </div>
            )}
            <div style={{ textAlign: "right" }}>
              <button onClick={resetData} style={{ background: "none", border: "none", fontSize: 11, color: "#94a3b8", cursor: "pointer", textDecoration: "underline" }}>Reset to original data</button>
            </div>
          </div>
        )}

        {/* PROJECTS */}
        {tab === "projects" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
              <input placeholder="Search..." value={search} onChange={function(e) { setSearch(e.target.value); }} style={{ ...inputStyle, flex: 1, minWidth: 150 }} />
              <select value={filterYear} onChange={function(e) { setFilterYear(e.target.value); }} style={{ ...inputStyle, width: "auto" }}>
                <option value="">All Years</option>
                {allYears.map(function(y) { return <option key={y} value={y}>{y}</option>; })}
              </select>
              <select value={filterLoc} onChange={function(e) { setFilterLoc(e.target.value); }} style={{ ...inputStyle, width: "auto" }}>
                <option value="">All Locations</option>
                {allLocations.map(function(l) { return <option key={l} value={l}>{l}</option>; })}
              </select>
              <select value={filterCat} onChange={function(e) { setFilterCat(e.target.value); }} style={{ ...inputStyle, width: "auto" }}>
                <option value="">All Categories</option>
                {allCategories.map(function(c) { return <option key={c} value={c}>{c}</option>; })}
              </select>
            </div>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>{filtered.length} projects</div>
            <div style={{ ...cardStyle, padding: 0, overflow: "auto", maxHeight: "60vh" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #e2e8f0", position: "sticky", top: 0, background: "#fff" }}>
                    {[["year","Year"],["contractor","Contractor"],["description","Description"],["location","Location"],["category","Category"],["cost","Cost"]].map(function(pair) {
                      return <th key={pair[0]} onClick={function() { handleSort(pair[0]); }} style={{ padding: "8px 10px", textAlign: pair[0] === "cost" ? "right" : "left", fontSize: 10, textTransform: "uppercase", color: "#64748b", cursor: "pointer", userSelect: "none" }}>
                        {pair[1]}{sortCol === pair[0] ? (sortDir === "asc" ? " \u25B2" : " \u25BC") : ""}
                      </th>;
                    })}
                    <th style={{ width: 40 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(function(p) {
                    return <tr key={p.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "8px 10px", fontWeight: 500 }}>{p.year}</td>
                      <td style={{ padding: "8px 10px" }}>{p.contractor || "\u2014"}</td>
                      <td style={{ padding: "8px 10px", maxWidth: 280 }}>{p.description}</td>
                      <td style={{ padding: "8px 10px", fontSize: 11 }}>{p.location || "\u2014"}</td>
                      <td style={{ padding: "8px 10px" }}><span style={{ fontSize: 10, background: "#f1f5f9", padding: "2px 6px", borderRadius: 4 }}>{p.category}</span></td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontFamily: "monospace" }}>{fmtCost(p.cost)}</td>
                      <td style={{ padding: "8px 6px" }}><button onClick={function() { setEditProject(p); }} style={{ background: "none", border: "1px solid #e2e8f0", borderRadius: 4, padding: "2px 8px", cursor: "pointer", fontSize: 10 }}>Edit</button></td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CONTRACTORS */}
        {tab === "contractors" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
              <input placeholder="Search contractors..." value={vendorSearch} onChange={function(e) { setVendorSearch(e.target.value); }} style={{ ...inputStyle, flex: 1, minWidth: 180 }} />
              <button onClick={function() { setShowAddVendor(true); }} style={{ padding: "8px 16px", border: "none", borderRadius: 6, background: navy, color: "#fff", cursor: "pointer", fontSize: 12 }}>+ Add</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
              {vendors.filter(function(v) {
                if (!vendorSearch) return true;
                return (v.name + v.trade + v.notes).toLowerCase().indexOf(vendorSearch.toLowerCase()) >= 0;
              }).map(function(v) {
                return <div key={v.id} style={cardStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{v.name}</div>
                      <span style={{ fontSize: 10, background: gold + "20", color: gold, padding: "2px 6px", borderRadius: 4 }}>{v.trade}</span>
                    </div>
                    <button onClick={function() { setEditVendor(v); }} style={{ background: "none", border: "1px solid #e2e8f0", borderRadius: 4, padding: "2px 8px", cursor: "pointer", fontSize: 10, height: 24 }}>Edit</button>
                  </div>
                  <div style={{ marginTop: 8, fontSize: 12, color: "#475569", lineHeight: 1.7 }}>
                    {v.phone && <div>{v.phone}</div>}
                    {v.email && <div>{v.email}</div>}
                    {v.address && <div>{v.address}</div>}
                  </div>
                  {v.notes && <div style={{ marginTop: 6, fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>{v.notes}</div>}
                </div>;
              })}
            </div>
          </div>
        )}

        {/* CALENDAR */}
        {tab === "calendar" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <button onClick={function() { setCalView("upcoming"); }} style={{ padding: "8px 16px", border: calView === "upcoming" ? "none" : "1px solid #cbd5e1", borderRadius: 6, background: calView === "upcoming" ? navy : "#fff", color: calView === "upcoming" ? "#fff" : "#333", cursor: "pointer", fontSize: 12 }}>Current & Upcoming</button>
              <button onClick={function() { setCalView("full"); }} style={{ padding: "8px 16px", border: calView === "full" ? "none" : "1px solid #cbd5e1", borderRadius: 6, background: calView === "full" ? navy : "#fff", color: calView === "full" ? "#fff" : "#333", cursor: "pointer", fontSize: 12 }}>Full Year</button>
            </div>
            {(calView === "upcoming" ? months.slice(currentIdx).concat(months.slice(0, currentIdx)) : months).map(function(m) {
              var cal = CALENDAR.find(function(c) { return c.month === m; });
              if (!cal) return null;
              var isCurrent = m === currentMonth;
              return <div key={m} style={{ ...cardStyle, marginBottom: 12, borderLeft: isCurrent ? "4px solid " + gold : "4px solid transparent" }}>
                <h3 style={{ margin: "0 0 8px", fontFamily: "Georgia", fontSize: 15, color: isCurrent ? gold : navy }}>{m}{isCurrent ? " \u2190 Current" : ""}</h3>
                {cal.tasks.map(function(t, i) {
                  var key = m + "-" + i;
                  return <label key={i} style={{ display: "flex", gap: 8, padding: "5px 0", borderBottom: "1px solid #f8f8f8", cursor: "pointer", fontSize: 13, lineHeight: 1.5, alignItems: "flex-start" }}>
                    <input type="checkbox" checked={!!calChecked[key]} onChange={function() { setCalChecked(function(c) { var n = Object.assign({}, c); n[key] = !c[key]; return n; }); }} style={{ marginTop: 4 }} />
                    <span style={{ textDecoration: calChecked[key] ? "line-through" : "none", opacity: calChecked[key] ? 0.5 : 1 }}>{t}</span>
                  </label>;
                })}
              </div>;
            })}
          </div>
        )}

        {/* BUDGET & RED FLAGS */}
        {tab === "budget" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
              <div style={cardStyle}>
                <h3 style={{ margin: "0 0 10px", fontFamily: "Georgia", fontSize: 15, color: navy }}>Spending by Year (2010+)</h3>
                {allYears.filter(function(y) { return yearNum(y) >= 2010; }).map(function(y) {
                  var spent = budgetByYear[y] || 0;
                  return <div key={y} style={{ marginBottom: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span>{y}</span><span style={{ fontFamily: "monospace", fontWeight: 500 }}>{fmtCost(spent)}</span></div>
                    <div style={{ height: 5, background: "#e2e8f0", borderRadius: 3 }}>
                      <div style={{ height: 5, background: spent > 40000 ? "#dc2626" : navy, borderRadius: 3, width: Math.min(100, spent / 600) + "%", transition: "width 0.3s" }}></div>
                    </div>
                  </div>;
                })}
              </div>
              <div style={cardStyle}>
                <h3 style={{ margin: "0 0 10px", fontFamily: "Georgia", fontSize: 15, color: navy }}>Top Categories</h3>
                {Object.entries(budgetByCat).filter(function(e) { return e[1].total > 0; }).sort(function(a, b) { return b[1].total - a[1].total; }).slice(0, 10).map(function(e) {
                  return <div key={e[0]} style={{ padding: "5px 0", borderBottom: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <span>{e[0]} ({e[1].count})</span><span style={{ fontFamily: "monospace", fontWeight: 600 }}>{fmtCost(e[1].total)}</span>
                  </div>;
                })}
              </div>
            </div>
            <div style={{ ...cardStyle, borderLeft: "4px solid #dc2626" }}>
              <h3 style={{ margin: "0 0 12px", fontFamily: "Georgia", fontSize: 16, color: "#dc2626" }}>Capital Expense Red Flags</h3>
              <p style={{ fontSize: 12, color: "#64748b", margin: "0 0 14px" }}>Items approaching or past expected replacement age.</p>
              {warnings.length === 0 ? <div style={{ color: "#94a3b8", fontSize: 13 }}>No warnings at this time.</div> :
                warnings.map(function(w, i) {
                  var bg = w.remaining <= 0 ? "#fef2f2" : w.remaining <= 1 ? "#fffbeb" : "#f0f9ff";
                  var bc = w.remaining <= 0 ? "#fecaca" : w.remaining <= 1 ? "#fde68a" : "#bfdbfe";
                  var tc = w.remaining <= 0 ? "#dc2626" : w.remaining <= 1 ? "#f59e0b" : "#3b82f6";
                  return <div key={i} style={{ padding: 12, borderRadius: 8, background: bg, border: "1px solid " + bc, marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{w.label} - {w.location}</span>
                      <span style={{ fontSize: 10, fontWeight: 600, color: tc, background: tc + "18", padding: "2px 8px", borderRadius: 99 }}>{w.remaining <= 0 ? "OVERDUE" : w.remaining <= 1 ? "DUE NOW" : w.remaining + " yrs left"}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>
                      Last: {w.lastDone} ({w.age}yr ago) | Lifespan: {w.lifespan}yr{w.contractor ? " | " + w.contractor : ""}{w.cost ? " | Cost: " + fmtCost(w.cost) : ""}
                    </div>
                  </div>;
                })
              }
            </div>
          </div>
        )}

        {/* AI CHAT */}
        {tab === "chat" && (
          <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 200px)" }}>
            <div style={{ flex: 1, ...cardStyle, borderRadius: "10px 10px 0 0", borderBottom: "none", padding: 20, overflowY: "auto" }}>
              {chatMsgs.map(function(m, i) {
                return <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", marginBottom: 10 }}>
                  <div style={{ maxWidth: "80%", padding: "10px 14px", borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px", background: m.role === "user" ? navy : "#f1f5f9", color: m.role === "user" ? "#fff" : "#1e293b", fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{m.content}</div>
                </div>;
              })}
              {chatBusy && <div style={{ fontSize: 13, color: "#94a3b8", padding: "10px 14px" }}>Thinking...</div>}
              <div ref={chatRef}></div>
            </div>
            <div style={{ display: "flex", gap: 8, ...cardStyle, borderRadius: "0 0 10px 10px", padding: 14 }}>
              <input value={chatInput} onChange={function(e) { setChatInput(e.target.value); }} onKeyDown={function(e) { if (e.key === "Enter") handleChat(); }} placeholder="Ask about projects, contractors, costs..." style={{ ...inputStyle, flex: 1 }} />
              <button onClick={handleChat} disabled={chatBusy} style={{ padding: "8px 20px", border: "none", borderRadius: 6, background: chatBusy ? "#94a3b8" : navy, color: "#fff", cursor: chatBusy ? "default" : "pointer", fontSize: 13 }}>Send</button>
            </div>
          </div>
        )}
      </div>

      {/* PROJECT FORM MODAL */}
      {(editProject || showAddProject) && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={function() { setEditProject(null); setShowAddProject(false); }}>
          <div style={{ background: "#fff", borderRadius: 14, padding: 28, width: "100%", maxWidth: 500, maxHeight: "85vh", overflow: "auto" }} onClick={function(e) { e.stopPropagation(); }}>
            <ProjectFormInner project={editProject} onSave={saveProject} onCancel={function() { setEditProject(null); setShowAddProject(false); }} categories={allCategories} locations={allLocations} />
          </div>
        </div>
      )}

      {/* VENDOR FORM MODAL */}
      {(editVendor || showAddVendor) && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={function() { setEditVendor(null); setShowAddVendor(false); }}>
          <div style={{ background: "#fff", borderRadius: 14, padding: 28, width: "100%", maxWidth: 440, maxHeight: "85vh", overflow: "auto" }} onClick={function(e) { e.stopPropagation(); }}>
            <VendorFormInner vendor={editVendor} onSave={saveVendor} onCancel={function() { setEditVendor(null); setShowAddVendor(false); }} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Form Components ── */
function ProjectFormInner({ project, onSave, onCancel, categories, locations }) {
  var [form, setForm] = useState(project || { year: "2025", contractor: "", description: "", cost: null, location: "", category: "General" });
  var set = function(k, v) { setForm(function(f) { var n = Object.assign({}, f); n[k] = v; return n; }); };
  var inputStyle = { width: "100%", padding: "8px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, fontFamily: "system-ui", boxSizing: "border-box" };
  var labelStyle = { display: "block", fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 3, textTransform: "uppercase" };

  return (
    <div>
      <h3 style={{ margin: "0 0 16px", fontFamily: "Georgia", fontSize: 18, color: "#1a2f4b" }}>{project ? "Edit Project" : "Add Project"}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><label style={labelStyle}>Year</label><input value={form.year} onChange={function(e) { set("year", e.target.value); }} style={inputStyle} /></div>
        <div><label style={labelStyle}>Location</label><select value={form.location} onChange={function(e) { set("location", e.target.value); }} style={inputStyle}><option value="">Select...</option>{locations.map(function(l) { return <option key={l} value={l}>{l}</option>; })}</select></div>
        <div style={{ gridColumn: "1 / -1" }}><label style={labelStyle}>Contractor</label><input value={form.contractor} onChange={function(e) { set("contractor", e.target.value); }} style={inputStyle} /></div>
        <div style={{ gridColumn: "1 / -1" }}><label style={labelStyle}>Description</label><textarea value={form.description} onChange={function(e) { set("description", e.target.value); }} rows={3} style={{ ...inputStyle, resize: "vertical" }} /></div>
        <div><label style={labelStyle}>Category</label><select value={form.category} onChange={function(e) { set("category", e.target.value); }} style={inputStyle}>{categories.map(function(c) { return <option key={c} value={c}>{c}</option>; })}</select></div>
        <div><label style={labelStyle}>Cost ($)</label><input type="number" step="0.01" value={form.cost != null ? form.cost : ""} onChange={function(e) { set("cost", e.target.value === "" ? null : parseFloat(e.target.value)); }} style={inputStyle} /></div>
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={{ padding: "8px 16px", border: "1px solid #cbd5e1", borderRadius: 6, background: "#fff", cursor: "pointer", fontSize: 13 }}>Cancel</button>
        <button onClick={function() { onSave(form); }} style={{ padding: "8px 20px", border: "none", borderRadius: 6, background: "#1a2f4b", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Save</button>
      </div>
    </div>
  );
}

function VendorFormInner({ vendor, onSave, onCancel }) {
  var [form, setForm] = useState(vendor || { name: "", trade: "", phone: "", email: "", address: "", notes: "" });
  var set = function(k, v) { setForm(function(f) { var n = Object.assign({}, f); n[k] = v; return n; }); };
  var inputStyle = { width: "100%", padding: "8px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, fontFamily: "system-ui", boxSizing: "border-box" };
  var labelStyle = { display: "block", fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 3, textTransform: "uppercase" };

  return (
    <div>
      <h3 style={{ margin: "0 0 16px", fontFamily: "Georgia", fontSize: 18, color: "#1a2f4b" }}>{vendor ? "Edit Contractor" : "Add Contractor"}</h3>
      <div style={{ display: "grid", gap: 10 }}>
        <div><label style={labelStyle}>Name</label><input value={form.name} onChange={function(e) { set("name", e.target.value); }} style={inputStyle} /></div>
        <div><label style={labelStyle}>Trade</label><input value={form.trade} onChange={function(e) { set("trade", e.target.value); }} style={inputStyle} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div><label style={labelStyle}>Phone</label><input value={form.phone} onChange={function(e) { set("phone", e.target.value); }} style={inputStyle} /></div>
          <div><label style={labelStyle}>Email</label><input value={form.email} onChange={function(e) { set("email", e.target.value); }} style={inputStyle} /></div>
        </div>
        <div><label style={labelStyle}>Address</label><input value={form.address} onChange={function(e) { set("address", e.target.value); }} style={inputStyle} /></div>
        <div><label style={labelStyle}>Notes</label><textarea value={form.notes} onChange={function(e) { set("notes", e.target.value); }} rows={2} style={{ ...inputStyle, resize: "vertical" }} /></div>
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={{ padding: "8px 16px", border: "1px solid #cbd5e1", borderRadius: 6, background: "#fff", cursor: "pointer", fontSize: 13 }}>Cancel</button>
        <button onClick={function() { onSave(form); }} style={{ padding: "8px 20px", border: "none", borderRadius: 6, background: "#1a2f4b", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Save</button>
      </div>
    </div>
  );
}
