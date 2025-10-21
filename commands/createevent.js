import {
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder
} from "discord.js";

// Slash command definition
export const data = new SlashCommandBuilder()
    .setName("createevent")
    .setDescription("Create a new event with role signup buttons")
    .addIntegerOption(opt =>
        opt.setName("carry")
            .setDescription("Number of Carries")
            .setRequired(true)
    )
    .addIntegerOption(opt =>
        opt.setName("boost")
            .setDescription("Number of Boosters")
            .setRequired(true)
    )
    .addIntegerOption(opt =>
        opt.setName("cull")
            .setDescription("Number of Cullers")
            .setRequired(true)
    )
    .addIntegerOption(opt =>
        opt.setName("leech")
            .setDescription("Number of Leechers")
            .setRequired(true)
    );



// Command execution
export async function execute(interaction) {
    const name = `${interaction.user.username}'s Group`;

    const carrys = interaction.options.getInteger("carry");
    const boosts = interaction.options.getInteger("boost");
    const cullers = interaction.options.getInteger("cull");
    const leechs = interaction.options.getInteger("leech");

    // Embed
    const embed = new EmbedBuilder()
        .setTitle(`📅 ${name}`)
        .setDescription("Click a button below to sign up for a role!")
        .addFields(
            { name: "💪 Carry", value: `0/${carrys}\n—`, inline: true },
            { name: "💉 Booster", value: `0/${boosts}\n—`, inline: true },
            { name: "💸 Culler", value: `0/${cullers}\n—`, inline: true },
            { name: "🪱 Leechers", value: `0/${leechs}\n—`, inline: true },
            { name: "🕓 Start Time", value: "Not set", inline: false }
        )
        .setColor(0x00AE86)
        .setTimestamp();

    // Role buttons
    const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("join_carry")
            .setLabel("💪 Carry")
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId("join_boost")
            .setLabel("💉 Booster")
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId("join_cull")
            .setLabel("💸 Culler")
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId("join_leech")
            .setLabel("🪱 Leecher")
            .setStyle(ButtonStyle.Danger)
    );

    // Time select menu
    const timeRow = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId("select_time")
            .setPlaceholder("🕓 Select a start time")
            .addOptions(generateTimeOptions())
    );

    // Send reply with embed, banner, buttons, and time selector
    const message = await interaction.reply({
        embeds: [embed],
        files: [],
        components: [buttonRow, timeRow],
        fetchReply: true
    });

    // Initialize global event tracking
    global.events ??= {};
    global.events[message.id] = {
        name,
        messageId: message.id,
        createdAt: Date.now(),
        roles: {
            carry: { max: carrys, users: [] },
            boost: { max: boosts, users: [] },
            cull: { max: cullers, users: [] },
            leech: { max: leechs, users: [] }
        },
        startTime: null
    };
}
