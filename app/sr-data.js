/* Spore Recruiter form lists (roles, locations, skills, screening questions) - same data as the add-on. */

/* ================= DATA ================= */
const CATS = [
 ["Home care & domestic","#8e5ba8"],["Healthcare & nursing","#d0486b"],["Hotel & restaurant","#e07a2c"],
 ["Office & corporate","#3d6fd1"],["IT & non-IT","#1aa0b8"],["Industrial & factory","#6b7a8f"],
 ["Technical & maintenance","#c98a12"],["Construction & civil","#a0632d"],["Skilled & unskilled labour","#7c8a3a"],
 ["Facility & housekeeping","#2f9e74"],["Security","#2c3e66"],["Retail & sales","#c2417f"],
 ["Logistics & warehouse","#4f6bb8"],["Contract & bulk hiring","#5d5fa8"],["Customised solutions","#b0912b"]
];
const CATCOLOR = Object.fromEntries(CATS);
const ROLES = {
 "Home care & domestic":["House Maid","Cook","Full-time Maid","Part-time Maid","Live-in Maid","Housekeeper","Home Cook","Cook (Veg)","Cook (Non-veg)","Cook cum Maid","Baby Care Taker","Nanny","Babysitter","Japa Maid","Patient Care Taker","Elder Care Taker","Companion for Elderly","Cook cum Nanny","Personal Driver","Driver cum Helper","Gardener","House Watchman","Utensil & Cleaning Help"],
 "Healthcare & nursing":["Staff Nurse (GNM)","Staff Nurse (B.Sc)","ANM Nurse","Home Nurse","Patient Care Assistant","Caregiver","Ward Boy","Ward Aya","Physiotherapist","Lab Technician","Pharmacist","Medical Receptionist","Dialysis Technician","OT Technician","Radiographer","Nursing Assistant"],
 "Hotel & restaurant":["Executive Chef","Sous Chef","Chef de Partie","Commis I","Commis II","Commis III","South Indian Cook","North Indian Cook","Chinese Cook","Tandoor Cook","Continental Chef","Pastry Chef","Baker","Barista","Bartender","Captain","Steward","Waiter","Restaurant Manager","F&B Manager","Front Office Executive","Hostess","Kitchen Helper","Dishwasher","Room Attendant","Bell Boy","Cashier (Restaurant)"],
 "Office & corporate":["Receptionist","Front Desk Executive","Admin Executive","HR Executive","HR Recruiter","Office Assistant","Accountant","Accounts Executive","Data Entry Operator","Telecaller","Customer Support Executive","Back Office Executive","Personal Assistant","Executive Assistant","Office Manager","MIS Executive","Computer Operator","Receptionist cum Admin"],
 "IT & non-IT":["Software Developer","Java Developer","Python Developer","Full Stack Developer","Frontend Developer","Web Designer","IT Support Engineer","Desktop Support Engineer","Network Engineer","System Administrator","QA / Software Tester","Digital Marketing Executive","Graphic Designer","BPO – Voice Process","BPO – Non-Voice Process"],
 "Industrial & factory":["Production Operator","Machine Operator","CNC Operator","VMC Operator","Factory Helper","Quality Inspector","QC Executive","Assembly Line Worker","Production Supervisor","Fitter","Turner","Store Keeper"],
 "Technical & maintenance":["Electrician","Plumber","Welder","AC Technician","Carpenter","Painter","Maintenance Technician","Lift Technician","DG Operator","STP Operator","Mechanic","Two-wheeler Mechanic","CCTV Technician","Refrigeration Technician","Multi-skilled Technician"],
 "Construction & civil":["Mason","Bar Bender","Tile Layer","Scaffolding Worker","Shuttering Carpenter","Site Engineer","Site Supervisor","Civil Engineer","Surveyor","Construction Helper","JCB Operator","Crane Operator","Safety Officer"],
 "Skilled & unskilled labour":["General Helper","Loader","Unloader","Packer","Labourer","Cleaner","Daily Wage Worker"],
 "Facility & housekeeping":["Housekeeping Staff","Housekeeping Supervisor","Pantry Staff","Pantry Boy","Janitor","Office Boy","Cleaning Staff","Facility Executive","Facility Manager"],
 "Security":["Security Guard","Lady Security Guard","Security Supervisor","Bouncer","Gatekeeper","Armed Guard (Gunman)","Personal Security Officer","CCTV Operator","Fire Safety Officer"],
 "Retail & sales":["Cashier","Sales Executive","Sales Associate","Store Manager","Merchandiser","Visual Merchandiser","Floor Supervisor","Billing Executive","Field Sales Executive","Promoter","Telesales Executive","Business Development Executive","Relationship Manager","Collection Executive","Field Executive","Store Helper"],
 "Logistics & warehouse":["Warehouse Staff","Picker","Picker & Packer","Inventory Executive","Delivery Executive","Bike Delivery Boy","Driver (LMV)","Driver (HMV)","Forklift Operator","Warehouse Supervisor","Logistics Coordinator","Dispatch Executive","Courier Boy","Cab Driver (Uber / Ola)","Auto Driver","Van Driver","Company Driver"],
 "Contract & bulk hiring":["Temporary Staff","Project-based Hire","Seasonal Worker","Volume / Bulk Hire"],
 "Customised solutions":["Beautician","Spa Therapist","Hair Stylist","Tailor","Gym Trainer","Yoga Trainer","Home Tutor","Pet Caretaker","VVIP Household Staff","Estate Manager","Estate Staff","Event Staff","Startup Hire","Personal Chef","Chauffeur","Butler"]
};
const ROLE_ALIAS = {"Security Guard":"watchman sg","Driver (LMV)":"car driver four wheeler","Driver (HMV)":"lorry truck heavy driver","Bike Delivery Boy":"swiggy zomato","Staff Nurse (GNM)":"nurse","Staff Nurse (B.Sc)":"nurse bsc","Office Boy":"peon","Captain":"restaurant captain","Waiter":"server","Cleaning Staff":"sweeper","Commis I":"commis","Telecaller":"bpo calling","Patient Care Assistant":"pca","House Maid":"maid servant domestic help hk","Housekeeper":"hk house keeping","Housekeeping Staff":"hk","Japa Maid":"baby care post delivery newborn","Baby Care Taker":"bby baby care child","Patient Care Taker":"patient attender bystander","Elder Care Taker":"old age elderly senior","Home Nurse":"patient care","Cook cum Maid":"all rounder"};
const EXP_SHORT = ["Fresher","6 months","1 year","2 years","3 years","4 years","5 years","6 years","8 years","10 years","10+ years","15+ years"];
const DUTIES = ["Cooking","Cleaning & mopping","Utensils / dish washing","Washing clothes","Ironing","Dusting","Bathroom cleaning","Baby care","Feeding baby","Baby bathing & massage","Child school drop / pick-up","Elder care","Patient care","Bathing & grooming patient","Diaper change","Feeding patient","Medicine reminders","Walking assistance","BP / sugar check","Grocery shopping","Pet care","Gardening","Driving","Night stay with patient","Companion / talking"];
const CUISINES = ["South Indian","North Indian","Chettinad","Kerala","Andhra","Brahmin style","Jain food","Diet / low-oil food","Diabetic-friendly","Baby food","Chinese","Continental","Tiffin items","Non-veg (chicken / mutton / fish)","Baking"];
const PATIENT_TYPES = ["Elderly assistance","Bed-ridden patient","Post-surgery care","Stroke / paralysis","Dementia / Alzheimer's","Parkinson's","Diabetic care","Cancer care","Fracture recovery","Ryles tube feeding","Catheter care","Tracheostomy care","Wound dressing","Physiotherapy assistance","Wheelchair patient","Oxygen support"];
const COMFORT = ["Comfortable with pets","Non-veg household OK","Big family (5+) OK","Can travel with family","Lift / apartment OK","Independent house OK","Elderly couple only","Working couple with kids","Can stay with single woman","Can stay with single man"];
const TIMINGS = ["6 AM – 10 AM","7 AM – 11 AM","8 AM – 12 PM","8 AM – 8 PM","9 AM – 6 PM","10 AM – 5 PM","6 AM – 2 PM","2 PM – 10 PM","4 PM – 8 PM","5 PM – 9 PM","8 PM – 8 AM","10 PM – 6 AM","Flexible timing"];
const CUSTOM = ["Mon–Fri only","Weekends only","Alternate days","Morning cooking only","Evening cooking only","2 hrs cleaning only","Only night stay for patient","Short-term (1–3 months)","Relief / replacement work","Only within 5 km of home","Needs travel allowance","Leave on festivals","Can extend hours if paid","Two houses same building","Hospital duty also OK"];
const STATES = ["Tamil Nadu","Kerala","Andhra Pradesh","Telangana","Karnataka","Puducherry","Odisha","West Bengal","Jharkhand","Bihar","Assam","Manipur","Meghalaya","Mizoram","Nagaland","Tripura","Chhattisgarh","Uttar Pradesh","Madhya Pradesh","Maharashtra","Rajasthan","Nepal"];
const HC_CATS = new Set(["Home care & domestic","Healthcare & nursing"]);
const YN = ["Yes","No"];
/* Vertical screening questions — one/many = pill choices, text = typed with suggestions */
const VQ = {
 "Security":[
  {k:"Height",t:"text",o:["5 ft 0 in","5 ft 3 in","5 ft 5 in","5 ft 6 in","5 ft 7 in","5 ft 8 in","5 ft 10 in","6 ft"],h:"PSARA minimum: 160 cm men / 150 cm women; many sites ask 5 ft 7 in"},
  {k:"Ex-serviceman / ex-police",t:"one",o:["Ex-Army","Ex-Navy / Air Force","Ex-Police / Paramilitary","No"]},
  {k:"Security training certificate",t:"one",o:["PSARA trained","Will attend training","No"]},
  {k:"Gun licence",t:"one",o:["Own licence & weapon","Licence only","No"]},
  {k:"Duty sites done",t:"many",o:["Corporate office","Apartment / gated","Factory / plant","Hospital","Mall / retail","Bank / ATM","Hotel","Events","Warehouse","Construction site"]},
  {k:"Duty hours OK",t:"many",o:["8 hrs","12 hrs","Night duty","Rotational"]},
  {k:"Uniform & shoes",t:"one",o:["Own uniform","Needs uniform"]}],
 "Logistics & warehouse":[
  {k:"Driving licence",t:"many",o:["Two-wheeler","LMV (car)","LMV transport / badge","HMV (heavy)","Forklift"]},
  {k:"Licence held for",t:"text",o:["Less than 1 year","1 year","2 years","3 years","5 years","10+ years"]},
  {k:"Vehicles driven",t:"many",o:["Bike / scooter","Car – manual","Car – automatic","SUV / MUV","Tempo / Tata Ace","Lorry / truck","Bus / van","Forklift / reach truck"]},
  {k:"Own two-wheeler",t:"one",o:["Yes – with RC & insurance","Yes","No"]},
  {k:"Chennai route knowledge",t:"one",o:["Very good","Average","New to city"]},
  {k:"Delivery / logistics brands",t:"many",o:["Swiggy","Zomato","Zepto","Blinkit","Instamart","Amazon","Flipkart","Porter","Rapido","Uber / Ola","Delhivery","Shadowfax","DTDC / courier"]},
  {k:"Warehouse skills",t:"many",o:["Picking & packing","Loading / unloading","Inventory counting","WMS / scanner","Billing / invoicing","Forklift"]}],
 "Healthcare & nursing":[
  {k:"Nursing qualification",t:"one",o:["GNM","B.Sc Nursing","ANM","DGNM / Diploma","Trained caretaker (no degree)","Physiotherapy","None"]},
  {k:"Nursing council registration",t:"one",o:["TN Nursing Council","Other state council","Applied","Not registered"]},
  {k:"Worked in",t:"many",o:["Hospital ward","ICU / CCU","OT","Emergency","Dialysis","Home care","Old age home","Clinic","Rehab centre"]},
  {k:"Clinical tasks",t:"many",o:["Injections / IV","Vitals & BP/sugar","Ryles tube feeding","Catheter care","Wound dressing","Suction / tracheostomy","Oxygen / nebulizer","Medicine management","Patient lifting & transfer"]},
  {k:"Duty type",t:"many",o:["12-hr day","12-hr night","24-hr home stay","8-hr hospital shift"]}],
 "Hotel & restaurant":[
  {k:"Outlet experience",t:"many",o:["Star hotel","Fine dining","Casual dining","QSR / fast food","Cloud kitchen","Café","Bar / pub","Banquet / catering","Bakery","Industrial canteen","Resort"]},
  {k:"Hotel category",t:"one",o:["5-star","4-star","3-star","Standalone restaurant","None"]},
  {k:"Kitchen section / cuisine",t:"many",o:["South Indian","North Indian","Chinese","Tandoor","Continental","Chettinad","Arabic / shawarma","Bakery & pastry","Biryani","Chaat / snacks","Juice & mocktails","Coffee / barista"]},
  {k:"Food safety training",t:"one",o:["FoSTaC / FSSAI certified","No"]},
  {k:"Service skills",t:"many",o:["Order taking","POS billing","Table setup","Wine / bar service","Room service","Guest handling","Upselling"]},
  {k:"Grooming & uniform OK",t:"one",o:YN}],
 "Office & corporate":[
  {k:"Computer skills",t:"many",o:["MS Word","MS Excel","Advanced Excel","Tally","Email","Google Sheets","Typing","CRM software","PowerPoint"]},
  {k:"Typing speed",t:"text",o:["20 wpm","30 wpm","40 wpm","50+ wpm","Tamil typing"]},
  {k:"Work mode",t:"many",o:["Office","Field","Hybrid","Work from home"]},
  {k:"Notice period",t:"one",o:["Immediate","15 days","30 days","60 days","90 days"]}],
 "IT & non-IT":[
  {k:"Notice period",t:"one",o:["Immediate","Serving notice","15 days","30 days","60 days","90 days"]},
  {k:"Current CTC (LPA)",t:"text",o:["Fresher","1.8 LPA","2.4 LPA","3 LPA","4 LPA","5 LPA","6 LPA","8 LPA","10 LPA","12+ LPA"]},
  {k:"Expected CTC (LPA)",t:"text",o:["2.4 LPA","3 LPA","4 LPA","5 LPA","6 LPA","8 LPA","10 LPA","12+ LPA"]},
  {k:"Work mode",t:"many",o:["Office","Hybrid","Remote"]},
  {k:"Process / domain",t:"many",o:["Voice","Non-voice","Chat","International","Domestic","Product","Service / IT consulting","Startup"]},
  {k:"LinkedIn / portfolio",t:"text",o:[]}],
 "Industrial & factory":[
  {k:"ITI / trade",t:"one",o:["Fitter","Electrician","Welder","Turner","Machinist","MMV","Electronics","Not ITI"]},
  {k:"Machines operated",t:"many",o:["CNC","VMC","Lathe","Press","Injection moulding","Packing machine","Grinding","Milling","Boiler","Forklift"]},
  {k:"Industry",t:"many",o:["Automobile","Auto ancillary","Electronics","Textile / garments","Pharma","FMCG","Food processing","Plastics","Steel / metal","Leather"]},
  {k:"Shifts OK",t:"many",o:["General","Rotational","Night","12-hr"]},
  {k:"Canteen / transport needed",t:"many",o:["Canteen","Company bus","Hostel / room"]}],
 "Technical & maintenance":[
  {k:"ITI / trade certificate",t:"one",o:["Yes – ITI","Yes – Diploma","Experience only"]},
  {k:"Electrical licence",t:"one",o:["Wireman licence","Supervisor licence","None"]},
  {k:"Work done in",t:"many",o:["Homes","Apartments","Offices","Hotels","Hospitals","Factories","Malls"]},
  {k:"Own tools",t:"one",o:YN},
  {k:"Work at height OK",t:"one",o:YN}],
 "Construction & civil":[
  {k:"Site experience",t:"many",o:["Residential building","Commercial building","Villa / independent house","Road / highway","Industrial","Interior fit-out","Metro / infra"]},
  {k:"Coming with team",t:"text",o:["Alone","2–5 people","5–10 people","10–20 people","20+ people"],h:"Useful for bulk site hiring"},
  {k:"Safety training",t:"one",o:["Yes – certified","Basic","No"]},
  {k:"Work at height / scaffold OK",t:"one",o:YN},
  {k:"Pay type",t:"one",o:["Daily wage","Monthly","Contract / piece rate"]}],
 "Skilled & unskilled labour":[
  {k:"Heavy lifting OK",t:"one",o:YN},
  {k:"Coming with team",t:"text",o:["Alone","2–5 people","5–10 people","10+ people"]},
  {k:"Pay type",t:"one",o:["Daily wage","Weekly","Monthly"]},
  {k:"Can work at",t:"many",o:["Warehouse","Factory","Construction site","Events","Shifting / packers & movers","Godown"]}],
 "Facility & housekeeping":[
  {k:"Sites worked",t:"many",o:["Corporate office","IT park","Hospital","Mall","Apartment","Hotel","Factory","School / college","Airport / metro"]},
  {k:"Machines handled",t:"many",o:["Scrubber","Vacuum cleaner","Floor polisher","High-pressure jet","None"]},
  {k:"Cleaning chemicals knowledge",t:"one",o:["Yes – trained","Basic","No"]},
  {k:"Pantry / tea service",t:"one",o:YN}],
 "Retail & sales":[
  {k:"Sector",t:"many",o:["Supermarket / grocery","Apparel / fashion","Electronics / mobile","Jewellery","Pharmacy","Footwear","FMCG distribution","Real estate","Insurance / banking","Automobile showroom","Furniture"]},
  {k:"Sales type",t:"many",o:["In-store","Field sales","B2B","Telesales","Target-based"]},
  {k:"Billing software",t:"one",o:["Yes","No"]},
  {k:"Own vehicle for field",t:"one",o:YN}],
 "Contract & bulk hiring":[
  {k:"Coming with team",t:"text",o:["Alone","5 people","10 people","25 people","50+ people"]},
  {k:"Available for",t:"one",o:["1 week","1 month","3 months","6 months","Long term"]},
  {k:"Pay type",t:"one",o:["Daily wage","Weekly","Monthly"]}],
 "Customised solutions":[
  {k:"Worked for VIP / HNI homes",t:"one",o:YN},
  {k:"Confidentiality / NDA OK",t:"one",o:YN},
  {k:"Travel with employer",t:"many",o:["Within city","Other cities","Abroad"]},
  {k:"Uniform & grooming OK",t:"one",o:YN}],
 "Home care & domestic":[
  {k:"Household type worked",t:"many",o:["Nuclear family","Joint family","Elderly couple","Working couple with kids","NRI / expat family","VIP household"]},
  {k:"Worked through agency before",t:"one",o:["Yes","No"]},
  {k:"Longest stay in one house",t:"text",o:["Less than 6 months","6 months","1 year","2 years","3 years","5+ years"]}]
};
const STAGES = ["New","Screened","Shortlisted","Profile sent","Interview scheduled","Selected","Joined","On hold","Rejected","Dropped out","Left – replace"];
const TAGS = ["Urgent joiner","Verified","Ex-serviceman","Placed by Spore before","Reference available","Stable – long tenure","Good communication","Overseas ready","Can join with team","Will accept lower salary","Red flag – job hopper","Red flag – salary too high","Red flag – attitude","Red flag – fake details","Do not call"];
const REASONS = ["Low salary","Long distance / travel","Company closed","Contract ended","Employer moved / shifted","Health reasons","Family reasons","Relocated","Looking for growth","Better timing","Too much work","Problem with employer","First job","Back from abroad","Studying / break"];
const RX = { cook:/cook|chef|kitchen|cuisine|baker/i, patient:/patient|elder|nurse|caregiver|ward|attendant|companion|physio|aya|care taker|old/i, baby:/baby|nanny|japa|child|babysit/i };

const CHN = ["Virugambakkam","Vadapalani","Valasaravakkam","Saligramam","KK Nagar","Ashok Nagar","Kodambakkam","T Nagar","West Mambalam","Guindy","Saidapet","Alwarpet","Mylapore","Adyar","Besant Nagar","Thiruvanmiyur","Velachery","Tambaram","Chromepet","Pallavaram","Porur","Ramapuram","Nungambakkam","Egmore","Anna Nagar","Mogappair","Ambattur","Avadi","Poonamallee","Koyambedu","Arumbakkam","Aminjikarai","Kilpauk","Purasawalkam","Perambur","Kolathur","Villivakkam","Madhavaram","Red Hills","Tondiarpet","Royapuram","Washermanpet","George Town","Triplicane","Royapettah","Teynampet","Chetpet","Thousand Lights","Perungudi","Thoraipakkam","Sholinganallur","Navalur","Siruseri","Kelambakkam","Medavakkam","Pallikaranai","Madipakkam","Nanganallur","Alandur","St. Thomas Mount","Meenambakkam","Kundrathur","Mangadu","Iyyappanthangal","Alapakkam","Maduravoyal","Vanagaram","Thiruverkadu","Padi","Korattur","Thirumullaivoyal","Ennore","Tiruvottiyur","Manali","Selaiyur","Perungalathur","Vandalur","Urapakkam","Guduvanchery","Sriperumbudur","Oragadam","Irungattukottai","Kottivakkam","Palavakkam","Neelankarai","Injambakkam","Karapakkam","Ekkattuthangal","Nesapakkam","MGR Nagar","Jafferkhanpet","Choolaimedu","Shenoy Nagar","Pammal","Anakaputhur","Kovur","Gerugambakkam","Mugalivakkam","Manapakkam","Nandambakkam","Kattupakkam","Mount Road","Kotturpuram","Raja Annamalaipuram","Santhome","ECR","OMR","Keelkattalai","Hasthinapuram","Thirumazhisai","Chetpet"];
const TN = ["Chennai","Coimbatore","Madurai","Tiruchirappalli","Salem","Tirunelveli","Tiruppur","Erode","Vellore","Thoothukudi","Thanjavur","Dindigul","Kanchipuram","Chengalpattu","Tiruvallur","Gummidipoondi","Hosur","Nagercoil","Kumbakonam","Karur","Cuddalore","Villupuram","Krishnagiri","Namakkal","Pudukkottai","Sivakasi","Ooty","Kodaikanal","Ramanathapuram","Nagapattinam","Tiruvannamalai","Ariyalur","Perambalur","Theni","Virudhunagar","Kallakurichi","Ranipet","Tirupattur","Dharmapuri","Mayiladuthurai","Thiruvarur","Tenkasi","Sivaganga","Karaikudi","Pollachi","Arakkonam"];
const IN = [["Puducherry","Puducherry"],["Bengaluru","Karnataka"],["Mysuru","Karnataka"],["Mangaluru","Karnataka"],["Hyderabad","Telangana"],["Visakhapatnam","Andhra Pradesh"],["Vijayawada","Andhra Pradesh"],["Tirupati","Andhra Pradesh"],["Nellore","Andhra Pradesh"],["Kochi","Kerala"],["Thiruvananthapuram","Kerala"],["Kozhikode","Kerala"],["Thrissur","Kerala"],["Palakkad","Kerala"],["Mumbai","Maharashtra"],["Pune","Maharashtra"],["Nagpur","Maharashtra"],["Delhi","Delhi"],["Noida","Uttar Pradesh"],["Gurugram","Haryana"],["Kolkata","West Bengal"],["Ahmedabad","Gujarat"],["Surat","Gujarat"],["Vadodara","Gujarat"],["Goa","Goa"],["Jaipur","Rajasthan"],["Lucknow","Uttar Pradesh"],["Kanpur","Uttar Pradesh"],["Varanasi","Uttar Pradesh"],["Patna","Bihar"],["Bhubaneswar","Odisha"],["Guwahati","Assam"],["Chandigarh","Chandigarh"],["Indore","Madhya Pradesh"],["Bhopal","Madhya Pradesh"],["Ranchi","Jharkhand"],["Raipur","Chhattisgarh"],["Dehradun","Uttarakhand"],["Ludhiana","Punjab"],["Siliguri","West Bengal"]];
const ABROAD = [["Dubai","UAE"],["Abu Dhabi","UAE"],["Sharjah","UAE"],["Doha","Qatar"],["Riyadh","Saudi Arabia"],["Jeddah","Saudi Arabia"],["Dammam","Saudi Arabia"],["Kuwait City","Kuwait"],["Muscat","Oman"],["Manama","Bahrain"],["Singapore","Singapore"],["Kuala Lumpur","Malaysia"],["Malé","Maldives"]];
const LOC_ALIAS = {"T Nagar":"thyagaraya nagar tnagar","KK Nagar":"kknagar","Bengaluru":"bangalore","Mysuru":"mysore","Mangaluru":"mangalore","Tiruchirappalli":"trichy","Thoothukudi":"tuticorin","Thiruvananthapuram":"trivandrum","Kochi":"cochin ernakulam","Puducherry":"pondicherry pondy","Gurugram":"gurgaon","Mumbai":"bombay","Kolkata":"calcutta","Visakhapatnam":"vizag","Ooty":"udhagamandalam","St. Thomas Mount":"mount","Kanchipuram":"kanchi","Tirunelveli":"nellai","Kumbakonam":"kumbakonam","Mylapore":"mylai","OMR":"old mahabalipuram road it corridor","ECR":"east coast road","Anna Nagar":"annanagar","Ashok Nagar":"ashoknagar","Sholinganallur":"shollinganallur"};
const LOCS = [...new Set(CHN)].map(a=>({label:a+", Chennai",meta:"Chennai",alias:LOC_ALIAS[a]||"",w:3}))
 .concat(TN.map(c=>({label:c+", Tamil Nadu",meta:"Tamil Nadu",alias:LOC_ALIAS[c]||"",w:2})))
 .concat(IN.map(([c,s])=>({label:c+", "+s,meta:"India",alias:LOC_ALIAS[c]||"",w:1})))
 .concat(ABROAD.map(([c,s])=>({label:c===s?c:c+", "+s,meta:"Overseas",alias:"gulf abroad",w:1})))
 .concat([{label:"Anywhere in Chennai",meta:"Flexible",w:2},{label:"Anywhere in Tamil Nadu",meta:"Flexible",w:2},{label:"Anywhere in India",meta:"Flexible",w:1},{label:"Gulf (any country)",meta:"Overseas",w:1}]);

const EDU = ["Below 10th","8th pass","10th (SSLC)","12th (HSC)","ITI","Diploma","Polytechnic","ANM","GNM","B.Sc Nursing","Diploma in Hotel Management","BHM (Hotel Management)","BA","B.Com","B.Sc","BBA","BCA","B.E / B.Tech","MBA","MCA","M.Com","M.Sc","MA","Post Graduate","Not studied"];
const LANGS = ["Tamil","English","Hindi","Telugu","Malayalam","Kannada","Bengali","Odia","Marathi","Urdu","Gujarati","Punjabi","Assamese","Konkani","Tulu","Sourashtra","Badaga","Kodava","Nepali","Manipuri","Bhojpuri","Maithili","Santali","Khasi","Mizo","Bodo","Sindhi","Kashmiri","Dogri","Sanskrit","Sinhala","Arabic","Malay","Tagalog","Mandarin","French","German","Japanese","Russian","Spanish"];
const SKILLS = ["Veg cooking","Non-veg cooking","South Indian cooking","North Indian cooking","Chinese cooking","Tandoor","Baking","Latte art","Coffee making","Mixology","Table service","Order taking","Housekeeping","Laundry & ironing","Child care","Elderly care","Bed-ridden patient care","Injection / IV","Vitals monitoring","First aid","Two-wheeler licence","Four-wheeler licence","Heavy vehicle licence","Badge licence","Route knowledge – Chennai","Forklift licence","MS Office","MS Excel","Tally","GST filing","Typing","Telecalling","Customer handling","Communication skills","Cash handling","POS billing","Inventory management","SAP","Arc welding","TIG welding","MIG welding","House wiring","Industrial wiring","AC servicing","Plumbing","Carpentry","Painting","AutoCAD","CNC programming","Java","Python","React","SQL","Networking","Hardware troubleshooting","Fire fighting","Security patrolling","CCTV monitoring","Ex-servicemen","Sales","Field work","Night shift OK"];
const SOURCES = ["Naukri","Indeed","Apna","WorkIndia","Job Hai","Shine","foundit (Monster)","LinkedIn","Quikr Jobs","OLX","Facebook","Instagram","WhatsApp","Referral","Walk-in","sporemanpower.com","Old database","Telegram","Poster / Flyer"];
const EXP = ["Fresher","Below 6 months","6 months","1 year","1.5 years","2 years","3 years","4 years","5 years","6 years","7 years","8 years","10 years","10+ years","15+ years"];
const STATUSES = ["Interested","Shortlisted","Call back","No answer","Switched off","Not interested","Wrong number","To call"];
const STATUS_CLS = {"Interested":"int","Shortlisted":"int","Call back":"cb","No answer":"cb","Switched off":"cb","Not interested":"no","Wrong number":"no","To call":"cb"};

/* ===== Skills library by vertical (role-aware suggestions) ===== */
const SKILLS_BY_CAT = {
 "Home care & domestic":["Sweeping & mopping","Utensil washing","Washing machine use","Hand washing clothes","Ironing & folding","Dusting & cleaning","Bathroom & toilet cleaning","Kitchen cleaning","Fridge & microwave cleaning","Deep cleaning","Veg cooking","Non-veg cooking","South Indian breakfast","Chapati / roti making","Tiffin & lunch box","Meal planning","Grocery shopping","Vegetable cutting","Newborn care","Baby bathing & oil massage","Baby feeding & sterilising bottles","Diaper changing","Toddler play & sleep routine","School drop & pick-up","Homework help","Elderly companionship","Medicine reminders","Walking & mobility support","Pet feeding & walking","Plant watering & gardening","Car washing","House-sitting","Guest serving","Festival & pooja preparation"],
 "Healthcare & nursing":["Vitals monitoring (BP, pulse, SpO2)","Blood sugar check (glucometer)","Injection – IM / IV / SC","IV cannulation","IV fluid management","Ryles tube feeding","Catheter care","Tracheostomy care","Suctioning","Wound dressing","Bedsore prevention & care","Patient positioning & turning","Bed bath & sponging","Patient lifting & transfer","Wheelchair handling","Oxygen cylinder / concentrator","Nebulization","Medication administration","Charting & documentation","ICU care","Post-operative care","Dialysis care","Stroke / paralysis care","Dementia care","Palliative care","Physiotherapy exercises","First aid & CPR","BLS certified","Infection control","Diabetic diet support"],
 "Hotel & restaurant":["South Indian cuisine","North Indian cuisine","Chettinad cuisine","Chinese / Indo-Chinese","Tandoor","Continental","Biryani","Arabic / shawarma","Grill & BBQ","Bakery & pastry","Cake decoration","Mise en place","Food plating","Bulk / banquet cooking","Menu costing","Kitchen hygiene (FSSAI)","Inventory & stores","Espresso & latte art","Cold coffee & shakes","Mocktails & juices","Bartending & mixology","Order taking","Table setup & service","Fine-dining service","Room service","POS / KOT billing","Guest handling","Front office / check-in","Opera PMS","Housekeeping – room making","Laundry & linen","Upselling"],
 "Office & corporate":["MS Word","MS Excel","Advanced Excel (VLOOKUP, Pivot)","Google Sheets","PowerPoint","Tally ERP / Prime","GST filing","TDS","Bank reconciliation","Payroll processing","Accounts payable / receivable","Data entry – fast typing","Tamil typing","Email drafting","Front desk & visitor management","Calendar & travel booking","Filing & documentation","Petty cash","Recruitment / sourcing","Naukri / job portal use","Onboarding & HR docs","Telecalling","Inbound customer support","Outbound sales calling","CRM usage (Zoho / HubSpot)","Report / MIS preparation","Purchase & vendor follow-up","Courier & dispatch handling"],
 "IT & non-IT":["Java","Spring Boot","Python","Django / Flask","JavaScript","React","Angular","Node.js","PHP / Laravel",".NET / C#","SQL / MySQL","MongoDB","AWS","Azure","DevOps / CI-CD","Docker / Kubernetes","Manual testing","Automation testing (Selenium)","API testing (Postman)","Android development","Flutter","UI/UX design","Figma","WordPress","SEO","Google Ads","Social media marketing","Graphic design (Photoshop)","Video editing","Hardware & networking","Windows server","Linux administration","Firewall / CCNA","Desktop support","Voice process","Non-voice / chat process","International process","Night shift (US/UK)"],
 "Industrial & factory":["CNC operation","CNC programming","VMC operation","Lathe operation","Milling","Grinding","Press / power press","Injection moulding","Blow moulding","Sheet metal","Assembly line work","Quality inspection","Vernier & micrometer","Gauge checking","5S","Kaizen","Lean manufacturing","SAP (PP / MM)","Production planning","Packing machine","Material handling","Forklift operation","Store keeping & GRN","Boiler operation","Shift supervision","Safety & PPE","Electronics soldering","SMT line","Textile machine","Garment stitching"],
 "Technical & maintenance":["House wiring","Industrial wiring","Panel board wiring","DB & MCB fitting","Motor rewinding","Inverter & UPS","Solar installation","Plumbing – fittings","Pipe line work (CPVC / GI)","Bathroom fittings","Water tank & motor repair","AC installation","AC gas filling & service","Refrigerator repair","Washing machine repair","RO water purifier service","CCTV installation","Lift maintenance","DG set operation","STP / WTP operation","Arc welding","TIG welding","MIG welding","Gas cutting","Carpentry – furniture","Modular kitchen fitting","Painting – interior","Painting – texture / putty","Tile & grout repair","Two-wheeler service","Car mechanic","Preventive maintenance"],
 "Construction & civil":["Brick work","Plastering","Concrete work","Shuttering","Bar bending & tying","Tile laying","Granite / marble laying","Waterproofing","False ceiling (gypsum)","Painting","Scaffolding erection","Steel fabrication","Drawing reading","AutoCAD","Site supervision","Quantity estimation (BOQ)","Surveying – total station","Levelling","Excavation","JCB operation","Crane operation","Concrete mixer operation","Safety (height work)","Labour management","Material indent & stores"],
 "Skilled & unskilled labour":["Loading & unloading","Packing","Carton making","Labelling","Sorting","Cleaning","Material shifting","Godown work","Event setup","Tent & chair arrangement","Furniture shifting","Garden work","Digging","Night work OK","Heavy lifting"],
 "Facility & housekeeping":["Office housekeeping","Washroom maintenance","Floor scrubbing machine","Vacuum cleaning","Floor polishing","Glass & facade cleaning","High-rise cleaning (rope)","Pantry & tea service","Coffee machine handling","Garbage segregation","Pest control assistance","Chemical dilution","Hospital housekeeping","Mall housekeeping","Carpet shampooing","Landscaping","Facility checklist & reporting","Front desk support"],
 "Security":["Access control","Visitor management","Gate pass & register","CCTV monitoring","Patrolling","Fire fighting","Fire alarm & extinguisher","First aid","Crowd control","Vehicle checking","Frisking","Parking management","Night duty","Report writing","Emergency evacuation","Bank / ATM guarding","Armed guarding (gun licence)","Bouncer / event security","Personal security (PSO)","Supervisor – shift handling","Ex-servicemen","PSARA training"],
 "Retail & sales":["Customer handling","Product demonstration","Billing / POS","Cash handling","UPI & card payments","Stock arrangement","Visual merchandising","Inventory counting","Shelf replenishment","Apparel folding & display","Mobile & electronics knowledge","Jewellery knowledge","Pharmacy billing","Field sales","Lead generation","Cold calling","Target achievement","B2B sales","Channel / distributor sales","Loan / insurance sales","Real estate site visits","Collection & recovery","Telesales","Negotiation","Local area knowledge"],
 "Logistics & warehouse":["Two-wheeler riding","Four-wheeler driving – manual","Four-wheeler driving – automatic","Heavy vehicle driving","Highway / long-distance driving","Night driving","Google Maps navigation","Chennai route knowledge","Delivery app usage","COD cash handling","Picking & packing","Scanner / WMS","Inventory counting","Cycle count","Dispatch & invoicing","E-way bill","Forklift operation","Reach truck","Pallet jack","Loading & unloading","Cold chain","Courier sorting","Vehicle maintenance","Badge / commercial licence"],
 "Contract & bulk hiring":["Team leading","Daily attendance handling","Shift work","Event staffing","Seasonal work","Night work OK","Can bring team"],
 "Customised solutions":["Butler service","Table etiquette","Wardrobe management","Personal shopping","Estate management","Pet care","Bridal makeup","Facial & cleanup","Waxing & threading","Hair cut & styling","Manicure & pedicure","Spa massage","Tailoring & alterations","Blouse stitching","Embroidery","Personal training","Yoga instruction","Home tuition – Maths","Home tuition – English","Hindi tuition","Chauffeur – luxury cars","Event hospitality","Confidential / VIP handling"]
};
const ALL_SKILLS = [...new Set(Object.values(SKILLS_BY_CAT).flat().concat(SKILLS))];
/* related roles to suggest after one is added */
const RELATED = {
 "Baby Care Taker":["Nanny","Japa Maid","Babysitter","Cook cum Nanny","House Maid"],
 "Nanny":["Baby Care Taker","Babysitter","Japa Maid"],
 "Japa Maid":["Baby Care Taker","Nanny","Home Nurse"],
 "Patient Care Taker":["Elder Care Taker","Home Nurse","Caregiver","Ward Aya","Companion for Elderly"],
 "Elder Care Taker":["Patient Care Taker","Companion for Elderly","Caregiver","Home Nurse"],
 "House Maid":["Cook cum Maid","Housekeeper","Utensil & Cleaning Help","Housekeeping Staff","Baby Care Taker"],
 "Cook":["Cook cum Maid","Home Cook","South Indian Cook","Commis I","Kitchen Helper"],
 "Home Cook":["Cook","Cook cum Maid","South Indian Cook"],
 "Security Guard":["Gatekeeper","Security Supervisor","CCTV Operator","House Watchman","Bouncer"],
 "Driver (LMV)":["Personal Driver","Company Driver","Cab Driver (Uber / Ola)","Delivery Executive","Chauffeur"],
 "Personal Driver":["Driver (LMV)","Chauffeur","Driver cum Helper"],
 "Delivery Executive":["Bike Delivery Boy","Courier Boy","Picker & Packer","Warehouse Staff"],
 "Waiter":["Steward","Captain","Kitchen Helper","Room Attendant"],
 "Steward":["Waiter","Captain","Room Attendant"],
 "Housekeeping Staff":["Cleaning Staff","Office Boy","Pantry Staff","Room Attendant","House Maid"],
 "Office Boy":["Pantry Boy","Office Assistant","Housekeeping Staff"],
 "Electrician":["Maintenance Technician","Multi-skilled Technician","AC Technician","Plumber"],
 "Plumber":["Maintenance Technician","Multi-skilled Technician","Electrician"],
 "Staff Nurse (GNM)":["Home Nurse","Patient Care Assistant","Staff Nurse (B.Sc)"],
 "Home Nurse":["Patient Care Taker","Staff Nurse (GNM)","Elder Care Taker"],
 "Telecaller":["Customer Support Executive","Telesales Executive","Data Entry Operator","BPO – Voice Process"],
 "Sales Executive":["Field Sales Executive","Sales Associate","Telesales Executive","Business Development Executive"],
 "Cashier":["Billing Executive","Sales Associate","Store Helper"],
 "Machine Operator":["Production Operator","CNC Operator","Factory Helper"],
 "General Helper":["Loader","Packer","Labourer","Factory Helper"],
 "Mason":["Construction Helper","Tile Layer","Bar Bender"],
 "Receptionist":["Front Desk Executive","Admin Executive","Office Assistant","Telecaller"]
};
/* Tamil / Hindi / everyday words recruiters hear on calls */
const LOCAL_ALIAS = {
 "Cook":"samayal samaiyal rasoiya khana bawarchi","Home Cook":"samayal veetu samayal","House Maid":"bai kaamwali veetu velai velaikari maid","Cook cum Maid":"all work samayal velai",
 "Security Guard":"chowkidar kaaval kavalkaran watchman gurkha security","Driver (LMV)":"ottunar driver car","Personal Driver":"veetu driver family driver","Nanny":"aaya ayah","Baby Care Taker":"kuzhandhai pappa paapa baby",
 "Japa Maid":"pirasavam delivery","Elder Care Taker":"periyavanga thatha paati old","Patient Care Taker":"noyaali patient attender","Staff Nurse (GNM)":"sister sevilier nurse","Home Nurse":"sister nurse",
 "General Helper":"udhaviyalar helper","Loader":"coolie loadman","Office Boy":"peon attender","Cleaning Staff":"sweeper safai suththam","Gardener":"thottakaran mali","Tailor":"darji thaiyal","Bike Delivery Boy":"swiggy zomato delivery boy","Painter":"painting","Mason":"kothanar mistri","Carpenter":"thachar badhai","Electrician":"wireman current","Plumber":"pipe"};
const COMPANIES = ["Private household / family","Apollo Hospitals","MIOT Hospital","Kauvery Hospital","SIMS Hospital","Fortis Malar","Gleneagles Global","Rela Hospital","Sri Ramachandra","Portea Medical","Care24","ITC Grand Chola","Taj Coromandel","Taj Club House","Hyatt Regency","The Leela Palace","Park Hyatt","Radisson Blu","Novotel","Hilton","Marriott","Accor","Saravana Bhavan","Adyar Ananda Bhavan (A2B)","Sangeetha","Murugan Idli Shop","Hotel Junior Kuppanna","Dindigul Thalappakatti","SS Hyderabad Biryani","KFC","McDonald's","Domino's","Starbucks","Barbeque Nation","G4S","SIS Security","Securitas","Topsgrup","Checkmate","Swiggy","Zomato","Zepto","Blinkit","Amazon","Flipkart","Delhivery","Ekart","Porter","Rapido","Uber","Ola","Shadowfax","DTDC","Professional Couriers","Reliance Retail","DMart","More Supermarket","Saravana Stores","Pothys","The Chennai Silks","GRT Jewellers","Lalithaa Jewellery","Tanishq","Vasanth & Co","Poorvika Mobiles","Sangeetha Mobiles","Hyundai","Ashok Leyland","TVS","Royal Enfield","Foxconn","Saint-Gobain","Daimler","Renault Nissan","Caterpillar","Dell","Samsung","Flex","Salcomp","Pegatron","TCS","Infosys","Cognizant","Wipro","HCLTech","Zoho","Freshworks","Accenture","Tech Mahindra","Sutherland","Teleperformance","HDFC Bank","ICICI Bank","Bajaj Finserv","Muthoot Finance","Urban Company","ISS Facility","JLL","CBRE","Sodexo","Compass Group","Updater Services (UDS)","L&T Construction","Shapoorji Pallonji","Casagrand","Prestige","Abroad – Gulf employer","Abroad – Singapore employer"];
const EMAIL_DOMAINS = ["gmail.com","yahoo.com","yahoo.in","outlook.com","hotmail.com","rediffmail.com","icloud.com"];
const NOTE_SNIPPETS = ["Very interested","Asked about salary details","Wants job near home","Will call back in evening","Busy at work, call after 7 PM","Needs time to discuss with family","Currently working, notice 15 days","Ready to join tomorrow","Asked for stay & food","Not comfortable with night shift","Expecting higher salary","Good communication","Sent job details on WhatsApp","Will send documents on WhatsApp","Referred a friend","Number belongs to relative"];
const TAGLINE = "Hire people you can trust.";

const ROLE_LIST = [];
const POPULAR = ["Security Guard","House Maid","Cook","Driver (LMV)","Baby Care Taker","Patient Care Taker","Elder Care Taker","Housekeeping Staff","Delivery Executive","Staff Nurse (GNM)","Home Nurse","Waiter","Steward","Captain","Office Boy","Telecaller","Sales Executive","Electrician","Plumber","AC Technician","General Helper","Personal Driver","Cook cum Maid","Nanny","Japa Maid","Receptionist","Data Entry Operator","Accountant","Cashier","Barista","Commis I","Kitchen Helper","Machine Operator","Production Operator","Warehouse Staff","Picker & Packer","Mason","Carpenter","Painter","Welder","Front Office Executive","Customer Support Executive","Field Sales Executive","Bike Delivery Boy","Security Supervisor","Lady Security Guard","Gatekeeper","Pantry Staff","Cleaning Staff","Facility Executive"];
for (const [c,rs] of Object.entries(ROLES)) for (const r of rs){ const pi=POPULAR.indexOf(r); ROLE_LIST.push({label:r,meta:c,cat:c,alias:(ROLE_ALIAS[r]||"")+" "+(LOCAL_ALIAS[r]||""),w:pi<0?0:(60-pi)/10}); }
