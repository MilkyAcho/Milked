import { OAuth } from "oauth";

export function getOAuthClient() {
	if (
		!process.env.TWITTER_CLIENT_ID ||
		!process.env.TWITTER_CLIENT_SECRET ||
		!process.env.TWITTER_CALLBACK_URL
	) {
		throw "Missing Twitter environment variables";
	}

	return new OAuth(
		"https://twitter.com/oauth/request_token",
		"https://twitter.com/oauth/access_token",
		process.env.TWITTER_CLIENT_ID,
		process.env.TWITTER_CLIENT_SECRET,
		"1.0A",
		process.env.TWITTER_CALLBACK_URL,
		"HMAC-SHA1",
	);
}
