import type { GetServerSideProps } from "next";
import { getOAuthClient } from "@/utils/oauth";
import { useState } from "react";
import Head from "next/head";

// Pre-made seamless cow-print tile (blobs already touch every edge so it
// repeats cleanly with no mirroring needed). See public/cow-print.png.
const COW_PRINT = "/cow-print.png";

export default function Home({ oauthUrl }: { oauthUrl: string }) {
	const [isHovered, setIsHovered] = useState(false);

	const handleRedirect = () => {
		window.location.href = oauthUrl;
	};

	return (
		<>
			<Head>
				<link rel="preconnect" href="https://fonts.googleapis.com" />
				<link
					rel="preconnect"
					href="https://fonts.gstatic.com"
					crossOrigin="anonymous"
				/>
				<link
					href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Bubblegum+Sans&display=swap"
					rel="stylesheet"
				/>
			</Head>
			<div
				style={{
					position: "relative",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: "center",
					minHeight: "100vh",
					width: "100%",
					overflow: "hidden",
					background:
						"linear-gradient(180deg, #ffa8d4 0%, #ff5fa8 55%, #ff2f8f 100%)",
					fontFamily: "'Baloo 2', 'Comic Sans MS', ui-rounded, sans-serif",
					padding: "24px",
				}}
			>
				{/* cow print band, top */}
				<div
					style={{
						position: "absolute",
						top: 0,
						left: 0,
						right: 0,
						height: 190,
						backgroundColor: "white",
						backgroundImage: `url("${COW_PRINT}")`,
						backgroundSize: "300px 300px",
						backgroundRepeat: "repeat",
						borderBottom: "6px solid black",
					}}
				/>

				{/* cow print band, bottom */}
				<div
					style={{
						position: "absolute",
						bottom: 0,
						left: 0,
						right: 0,
						height: 190,
						backgroundColor: "white",
						backgroundImage: `url("${COW_PRINT}")`,
						backgroundSize: "300px 300px",
						backgroundRepeat: "repeat",
						borderTop: "6px solid black",
					}}
				/>

				<div
					style={{
						position: "relative",
						zIndex: 1,
						background: "#fff5f9",
						borderRadius: 28,
						padding: "42px 36px",
						maxWidth: 440,
						width: "100%",
						textAlign: "center",
						border: "3px solid black",
						boxShadow: "0 24px 60px rgba(120, 0, 60, 0.35)",
					}}
				>
					<div
						style={{
							display: "inline-block",
							fontFamily: "'Bubblegum Sans', cursive",
							fontSize: 14,
							letterSpacing: "1.5px",
							color: "#ff2f8f",
							backgroundColor: "#ffe1f0",
							border: "2px solid #ff2f8f",
							borderRadius: 999,
							padding: "5px 16px",
							marginBottom: 18,
						}}
					>
						🐄 STATUS: UNCLAIMED
					</div>

					<h1
						style={{
							fontFamily: "'Bubblegum Sans', cursive",
							fontWeight: 400,
							fontSize: "clamp(28px, 6.5vw, 38px)",
							lineHeight: 1.25,
							margin: "0 0 16px",
							color: "#c40064",
						}}
					>
						Give up control, become{" "}
						<span style={{ color: "black" }}>Acho&apos;s</span> next cute cow
						🩷
					</h1>

					<p
						style={{
							fontFamily: "'Baloo 2', cursive",
							fontWeight: 500,
							fontSize: 16.5,
							color: "#7a1140",
							margin: "0 0 30px",
							lineHeight: 1.55,
						}}
					>
						One click brands your name, your bio, your face, your everything ~
						no take-backs, cutie. Are you sure you want to be milked? ✿
					</p>

					<button
						type="button"
						onClick={handleRedirect}
						onMouseEnter={() => setIsHovered(true)}
						onMouseLeave={() => setIsHovered(false)}
						style={{
							fontFamily: "'Bubblegum Sans', cursive",
							padding: "16px 30px",
							cursor: "pointer",
							backgroundColor: isHovered ? "#c40064" : "#ff2f8f",
							color: "white",
							border: "3px solid black",
							borderRadius: 999,
							fontSize: 18,
							letterSpacing: "0.5px",
							boxShadow: isHovered ? "0 4px 0 black" : "0 6px 0 black",
							transform: isHovered ? "translateY(2px)" : "translateY(0)",
							transition: "all 0.15s ease",
						}}
					>
						Give Up Control 💕
					</button>

					<div
						style={{
							fontFamily: "'Baloo 2', cursive",
							marginTop: 22,
							fontSize: 13,
							color: "#c9709a",
							fontWeight: 600,
						}}
					>
						owned &amp; operated by @MilkyAcho
					</div>
				</div>
			</div>
		</>
	);
}

export const getServerSideProps: GetServerSideProps = async (context) => {
	const { oauth_token } = context.req.cookies;

	if (oauth_token) {
		return {
			redirect: {
				destination: "/profile",
				permanent: false,
			},
		};
	}

	// Start OAuth flow
	const oauth = getOAuthClient();

	return new Promise((resolve) => {
		oauth.getOAuthRequestToken((error, token, tokenSecret) => {
			if (error) {
				resolve({ props: { error: "Auth failed" } });
				return;
			}

			context.res.setHeader(
				"Set-Cookie",
				`temp_oauth_secret=${tokenSecret}; Path=/; HttpOnly; Secure`,
			);

			resolve({
				props: {
					oauthUrl: `https://twitter.com/oauth/authorize?oauth_token=${token}`,
				},
			});
		});
	});
};
