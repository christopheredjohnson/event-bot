import {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    Collection
} from "discord.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const config = JSON.parse(fs.readFileSync("./config.json", "utf-8"));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

client.commands = new Collection();

// Load commands
const commandsPath = path.join(__dirname, "commands");
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith(".js"));
for (const file of commandFiles) {
    const command = await import(`./commands/${file}`);
    client.commands.set(command.data.name, command);
}

// Cleanup settings
const CLEANUP_INTERVAL = 60 * 1000;
const EVENT_LIFETIME = 60 * 60 * 1000;

client.once("ready", () => {
    console.log(`✅ Logged in as ${client.user.tag}`);

    setInterval(async () => {
        if (!global.events) return;
        const now = Date.now();

        for (const [id, event] of Object.entries(global.events)) {
            if (now - event.createdAt > EVENT_LIFETIME) {
                try {
                    const guild = client.guilds.cache.first();
                    if (guild) {
                        const channels = guild.channels.cache.filter(c => c.isTextBased());
                        for (const channel of channels.values()) {
                            try {
                                const msg = await channel.messages.fetch(event.messageId);
                                if (msg) await msg.delete();
                                break;
                            } catch { }
                        }
                    }
                } catch (err) {
                    console.error(`Error cleaning up event ${id}:`, err);
                }
                delete global.events[id];
            }
        }
    }, CLEANUP_INTERVAL);
});

client.on("interactionCreate", async interaction => {
    // Handle commands
    if (interaction.isChatInputCommand()) {
        const command = client.commands.get(interaction.commandName);
        if (command) await command.execute(interaction);
    }

    // Handle button interactions
    if (interaction.isButton()) {
        const messageId = interaction.message.id;
        const event = global.events?.[messageId];
        if (!event) return interaction.reply({ content: "Event not found.", ephemeral: true });

        const userId = interaction.user.id;

        // Leave button
        if (interaction.customId === "leave_event") {
            let leftRole = null;
            for (const [roleName, data] of Object.entries(event.roles)) {
                const idx = data.users.indexOf(userId);
                if (idx !== -1) {
                    data.users.splice(idx, 1);
                    leftRole = roleName;
                    break;
                }
            }
            if (!leftRole) return interaction.reply({ content: "You are not signed up.", ephemeral: true });

            const embed = EmbedBuilder.from(interaction.message.embeds[0]);
            updateEmbedFields(embed, event);
            const updatedRow = createButtonRow(event, userId);
            await interaction.update({ embeds: [embed], components: [updatedRow] });
            return;
        }

        // Join buttons
        const [action, role] = interaction.customId.split("_");
        if (action === "join") {
            const roleData = event.roles[role];
            if (!roleData) return interaction.reply({ content: "Invalid role.", ephemeral: true });

            if (isUserSignedUp(event, userId)) {
                return interaction.reply({ content: "You already joined this event.", ephemeral: true });
            }

            if (roleData.users.length >= roleData.max) {
                return interaction.reply({ content: "Role is full!", ephemeral: true });
            }

            roleData.users.push(userId);
            const embed = EmbedBuilder.from(interaction.message.embeds[0]);
            updateEmbedFields(embed, event);
            const updatedRow = createButtonRow(event, userId);
            await interaction.update({ embeds: [embed], components: [updatedRow] });
        }
    }

    // Handle time selection
    if (interaction.isStringSelectMenu() && interaction.customId === "select_time") {
        const unix = parseInt(interaction.values[0]);
        const event = global.events?.[interaction.message.id];
        if (!event) return interaction.reply({ content: "Event not found.", ephemeral: true });

        event.startTime = unix;

        const embed = EmbedBuilder.from(interaction.message.embeds[0]);
        updateEmbedFields(embed, event);
        await interaction.update({ embeds: [embed], components: interaction.message.components });
    }
});

// Helpers
function isUserSignedUp(event, userId) {
    return Object.values(event.roles).some(r => r.users.includes(userId));
}

function createButtonRow(event, userId) {
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("join_carry")
            .setLabel("💪 Carry")
            .setStyle(ButtonStyle.Primary)
            .setDisabled(event.roles.carry.users.length >= event.roles.carry.max),
        new ButtonBuilder()
            .setCustomId("join_boost")
            .setLabel("💉 Booster")
            .setStyle(ButtonStyle.Success)
            .setDisabled(event.roles.boost.users.length >= event.roles.boost.max),
        new ButtonBuilder()
            .setCustomId("join_cull")
            .setLabel("💸 Culler")
            .setStyle(ButtonStyle.Success)
            .setDisabled(event.roles.cull.users.length >= event.roles.cull.max),
        new ButtonBuilder()
            .setCustomId("join_leech")
            .setLabel("🪱 Leecher")
            .setStyle(ButtonStyle.Danger)
            .setDisabled(event.roles.leech.users.length >= event.roles.leech.max)
    );

    if (isUserSignedUp(event, userId)) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("leave_event")
                .setLabel("🚪 Leave")
                .setStyle(ButtonStyle.Secondary)
        );
    }

    return row;
}

// Generate 15-min interval options for time selection
function generateTimeOptions() {
    const now = new Date();
    now.setSeconds(0, 0);

    const options = [];
    for (let i = 0; i < 24; i++) { // 6 hours of 15-min increments
        const optionTime = new Date(now.getTime() + i * 15 * 60000);
        const unix = Math.floor(optionTime.getTime() / 1000);
        const label = optionTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        options.push(
            new StringSelectMenuOptionBuilder()
                .setLabel(label)
                .setDescription(`Start at ${label}`)
                .setValue(unix.toString())
        );
    }
    return options;
}

function updateEmbedFields(embed, event) {
    embed.setFields(
        { name: "💪 Carry", value: `${event.roles.carry.users.length}/${event.roles.carry.max}\n${event.roles.carry.users.map(u => `<@${u}>`).join(", ") || "—"}`, inline: true },
        { name: "💉 Booster", value: `${event.roles.boost.users.length}/${event.roles.boost.max}\n${event.roles.boost.users.map(u => `<@${u}>`).join(", ") || "—"}`, inline: true },
        { name: "💸 Culler", value: `${event.roles.cull.users.length}/${event.roles.cull.max}\n${event.roles.cull.users.map(u => `<@${u}>`).join(", ") || "—"}`, inline: true },
        { name: "🪱 Leecher", value: `${event.roles.leech.users.length}/${event.roles.leech.max}\n${event.roles.leech.users.map(u => `<@${u}>`).join(", ") || "—"}`, inline: true },
        { name: "🕓 Start Time", value: event.startTime ? `<t:${event.startTime}:R>` : "Not set", inline: false }
    );
}

client.login(config.token);
