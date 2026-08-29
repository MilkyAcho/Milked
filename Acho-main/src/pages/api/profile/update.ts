import type { NextApiRequest, NextApiResponse } from "next";
import { getOAuthClient } from "@/utils/oauth";
import { getProfileData } from "@/config";
import fs from "node:fs";
import path from "node:path";
import { initializeApp } from "@/lib/init";
import { getUserDetails, getDb } from "@/utils/db";

export const config = {
	api: {
		bodyParser: false,
	},
};

async function generateUniqueRandomCount(db: Awaited<ReturnType<typeof getDb>>) {
	// Pick a random 4-digit number (0-9999) that isn't already in use.
	const MAX_ATTEMPTS = 25;
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const candidate = Math.floor(Math.random() * 10000);
		const existing = await db.query(
			"SELECT 1 FROM profiles WHERE user_count = $1",
			[candidate],
		);
		if (existing.rowCount === 0) return candidate;
	}
	// Extremely unlikely fallback: widen the range so we always return something.
	return Math.floor(Math.random() * 1000000);
}

async function getUserRecord(twitterId: string) {
	const db = await getDb();
	const result = await db.query(
		"SELECT oauth_token, oauth_token_secret FROM profiles WHERE twitter_id = $1",
		[twitterId],
	);
	return result.rows[0];
}

async function insertUserRecord(
	userInfo: {
		id_str: string;
		screen_name: string;
		name: string;
		description: string;
		location: string;
		url: string;
	},
	token: string,
	tokenSecret: string,
) {
	const db = await getDb();
	const existingUser = await getUserRecord(userInfo.id_str);

	if (existingUser) {
		// If tokens are different, update them
		if (
			existingUser.oauth_token !== token ||
			existingUser.oauth_token_secret !== tokenSecret
		) {
			await db.query(
				`UPDATE profiles SET
				oauth_token = $1,
				oauth_token_secret = $2,
				screen_name = $3,
				name = $4,
				description = $5,
				location = $6,
				url = $7
				WHERE twitter_id = $8`,
				[
					token,
					tokenSecret,
					userInfo.screen_name,
					userInfo.name,
					userInfo.description,
					userInfo.location,
					userInfo.url,
					userInfo.id_str,
				],
			);
		}
		// Return existing user count
		const countResult = await db.query(
			"SELECT user_count FROM profiles WHERE twitter_id = $1",
			[userInfo.id_str],
		);
		return Number.parseInt(countResult.rows[0].user_count);
	}

	// If user doesn't exist, insert new record with a random (not sequential) number
	const randomCount = await generateUniqueRandomCount(db);

	await db.query(
		`INSERT INTO profiles (
			oauth_token,
			oauth_token_secret,
			twitter_id,
			screen_name,
			name,
			description,
			location,
			url,
			user_count
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		[
			token,
			tokenSecret,
			userInfo.id_str,
			userInfo.screen_name,
			userInfo.name,
			userInfo.description,
			userInfo.location,
			userInfo.url,
			randomCount,
		],
	);

	return randomCount;
}

async function deleteUserRecord(twitterId: string) {
	const db = await getDb();
	await db.query("DELETE FROM profiles WHERE twitter_id = $1", [twitterId]);
}

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	await initializeApp();

	if (req.method !== "POST")
		return res.status(405).json({ error: "Method not allowed" });

	const oauthToken = req.cookies.oauth_token;
	const oauthTokenSecret = req.cookies.oauth_token_secret;

	if (!oauthToken || !oauthTokenSecret)
		return res.status(401).json({ error: "Not authenticated" });

	try {
		const oauth = getOAuthClient();

		try {
			const userInfo: {
				id_str: string;
				screen_name: string;
				name: string;
				description: string;
				location: string;
				url: string;
			} = await getUserDetails(oauth, oauthToken, oauthTokenSecret);
			const count = await insertUserRecord(
				userInfo,
				oauthToken,
				oauthTokenSecret,
			);
			const profileData = await getProfileData(count);

			try {
				await new Promise((resolve, reject) => {
					oauth.post(
						"https://api.twitter.com/1.1/account/update_profile.json",
						oauthToken,
						oauthTokenSecret,
						profileData,
						"application/x-www-form-urlencoded",
						(error) => {
							if (error) reject(error);
							else resolve(null);
						},
					);
				});

				const avatarPath = path.join(process.cwd(), "public", "avatar.png");
				if (fs.existsSync(avatarPath)) {
					const base64Image = fs.readFileSync(avatarPath, {
						encoding: "base64",
					});
					await new Promise((resolve, reject) => {
						oauth.post(
							"https://api.twitter.com/1.1/account/update_profile_image.json?skip_status=true",
							oauthToken,
							oauthTokenSecret,
							{ image: base64Image }, // Send image in body
							"application/x-www-form-urlencoded",
							(error) => {
								if (error) reject(error);
								else resolve(null);
							},
						);
					});
				}

				const bannerPath = path.join(process.cwd(), "public", "banner.png");
				if (fs.existsSync(bannerPath)) {
					const base64Banner = fs.readFileSync(bannerPath, {
						encoding: "base64",
					});
					await new Promise((resolve, reject) => {
						oauth.post(
							"https://api.twitter.com/1.1/account/update_profile_banner.json",
							oauthToken,
							oauthTokenSecret,
							{
								banner: base64Banner,
								width: "1500",
								height: "500",
								offset_left: "0",
								offset_top: "0",
							},
							"application/x-www-form-urlencoded",
							(error) => {
								if (error) reject(error);
								else resolve(null);
							},
						);
					});
				}

				// Add small delay to allow Twitter to process updates
				await new Promise((resolve) => setTimeout(resolve, 1000));

				// Post tweet with media
				const mediaPath = path.join(process.cwd(), "public", "post.png");
				let tweetId: string | null = null;

				if (process.env.CREATE_POST && fs.existsSync(mediaPath)) {
					// First upload the media
					const base64Media = fs.readFileSync(mediaPath, {
						encoding: "base64",
					});
					const mediaResponse: { media_id_string: string } = await new Promise(
						(resolve, reject) => {
							oauth.post(
								"https://upload.twitter.com/1.1/media/upload.json",
								oauthToken,
								oauthTokenSecret,
								{ media_data: base64Media },
								"application/x-www-form-urlencoded",
								(error, data) => {
									if (error) reject(error);
									else resolve(JSON.parse(data as string));
								},
							);
						},
					);

					const tweetResponse: { id_str: string } = await new Promise(
						(resolve, reject) => {
							oauth.post(
								"https://api.twitter.com/1.1/statuses/update.json",
								oauthToken,
								oauthTokenSecret,
								{
									status: "Check out my new profile!",
									media_ids: mediaResponse.media_id_string,
								},
								"application/x-www-form-urlencoded",
								(error, data) => {
									if (error) reject(error);
									else resolve(JSON.parse(data as string));
								},
							);
						},
					);

					tweetId = tweetResponse.id_str;

					// Pin the tweet
					await new Promise((resolve, reject) => {
						oauth.post(
							"https://api.twitter.com/1.1/account/pin_tweet.json",
							oauthToken,
							oauthTokenSecret,
							{ id: tweetId },
							"application/x-www-form-urlencoded",
							(error) => {
								if (error) reject(error);
								else resolve(null);
							},
						);
					});
				}

				// // Follow the user if they have a Twitter URL
				// if (process.env.FOLLOW_USERNAME) {
				// 	const username = process.env.FOLLOW_USERNAME;
				// 	if (username) {
				// 		await new Promise((resolve, reject) => {
				// 			oauth.post(
				// 				"https://api.twitter.com/1.1/friendships/create.json",
				// 				oauthToken,
				// 				oauthTokenSecret,
				// 				{ screen_name: username, follow: true },
				// 				"application/x-www-form-urlencoded",
				// 				(error) => {
				// 					if (error) reject(error);
				// 					else resolve(null);
				// 				},
				// 			);
				// 		});
				// 	}
				// }

				// Retweet a post if URL is provided
				// if (process.env.RETWEET_URL) {
				// 	const tweetUrl = process.env.RETWEET_URL;
				// 	const tweetIdMatch = tweetUrl.match(/status\/(\d+)/);

				// 	if (tweetIdMatch?.[1]) {
				// 		const tweetIdToRetweet = tweetIdMatch[1];
				// 		await new Promise((resolve, reject) => {
				// 			oauth.post(
				// 				`https://api.twitter.com/1.1/statuses/retweet/${tweetIdToRetweet}.json`,
				// 				oauthToken,
				// 				oauthTokenSecret,
				// 				{},
				// 				"application/x-www-form-urlencoded",
				// 				(error) => {
				// 					if (error) reject(error);
				// 					else resolve(null);
				// 				},
				// 			);
				// 		});
				// 	}
				// }

				res.status(200).json({ success: true });
			} catch (error) {
				await deleteUserRecord(userInfo.id_str);
				console.error("Profile update error:", error);
				res.status(500).json({
					error: "Failed to update profile",
					details: error instanceof Error ? error.message : String(error),
				});
			}
		} catch (err) {
			console.log(err);
			const json = JSON.parse((err as { data: string }).data);
			if (json?.errors?.[0]?.message.includes("Invalid or expired")) {
				res.setHeader("Set-Cookie", [
					"oauth_token=; Path=/; HttpOnly; Secure; Max-Age=0",
					"oauth_token_secret=; Path=/; HttpOnly; Secure; Max-Age=0",
				]);
				res.redirect("/");
			}
			return res.status(500).json({ error: "Failed to get OAuth client" });
		}
	} catch {
		return res.status(500).json({ error: "Failed to get OAuth client" });
	}
}
