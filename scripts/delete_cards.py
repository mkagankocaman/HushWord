import json
import re
from pathlib import Path

# Base directory for JSON deck files
BASE_DIR = Path(__file__).resolve().parent.parent
DECKS_DIR = BASE_DIR / "src" / "decks"

print("Select cards file to manage:")
print("1) src/decks/tr.json (Turkish Deck - Default)")
print("2) src/decks/en.json (English Deck)")
choice = input("Enter choice (1 or 2, default: 1): ").strip()

filename = "en.json" if choice == "2" else "tr.json"
FILE_PATH = DECKS_DIR / filename

# 1. Read the JSON deck
if not FILE_PATH.exists():
    raise FileNotFoundError(f"{filename} could not be found at: {FILE_PATH}")

with open(FILE_PATH, "r", encoding="utf-8") as f:
    cards = json.load(f)

if not isinstance(cards, list):
    raise ValueError(f"Expected a JSON array of cards in {FILE_PATH}")

print(f"\nLoaded {len(cards)} cards from src/decks/{filename}.")

# 2. Get IDs to delete via prompt
user_input = input(
    "Enter the card IDs you want to delete (Format: separated by commas or spaces, e.g. '5, 12, 45' or '5 12 45'): "
)

# 3. Extract numbers from input as a set
ids_to_delete = set(map(int, re.findall(r"\d+", user_input)))

# 4. Filter out matching cards and re-index IDs starting from 1
filtered_cards = [card for card in cards if card["id"] not in ids_to_delete]

for new_id, card in enumerate(filtered_cards, start=1):
    card["id"] = new_id

# 5. Overwrite the JSON file directly
with open(FILE_PATH, "w", encoding="utf-8") as f:
    json.dump(filtered_cards, f, ensure_ascii=False, indent=2)
    f.write("\n")

deleted_count = len(cards) - len(filtered_cards)
print(
    f"✅ Process finished for src/decks/{filename}: {deleted_count} card(s) removed. Remaining card IDs updated from 1 to {len(filtered_cards)}."
)
