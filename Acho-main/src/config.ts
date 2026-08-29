export async function getProfileData(count: number) {
	const paddedCount = count.toString().padStart(4, "0");
	return {
		name: `Acho's Cattle #${paddedCount}`,
		url: "https://twitter.com/MilkyAcho",
		description: "Just another nameless cattle for @MilkyAcho I love being mindless for her ✿",
	};
}
