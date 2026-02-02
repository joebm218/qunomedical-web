// "use client";
// import React, { useState } from "react";

// export default function Home() {
//   const [status, setStatus] = useState("");

//   async function handleUpload(e: any) {
//     e.preventDefault();
//     const file = e.target.csv.files[0];
//     if (!file) return;
//     setStatus("Uploading...");

//     const formData = new FormData();
//     formData.append("file", file);
//     const res = await fetch("http://localhost:4000/upload", { method: "POST", body: formData });
//     const data = await res.json();
//     setStatus("Processing started — updates will appear in Slack.");
//   }

//   return (
//     <div className="flex flex-col items-center p-10">
//       <h1 className="text-2xl font-bold mb-4">Patient Event CSV Upload</h1>
//       <form onSubmit={handleUpload}>
//         <input type="file" name="csv" accept=".csv" className="mb-2" />
//         <button type="submit" className="bg-blue-600 text-white p-2 rounded">Upload</button>
//       </form>
//       <p className="mt-4">{status}</p>
//     </div>
//   );
// }
