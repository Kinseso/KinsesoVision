// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

/// Local simulation only. No asset transfers, redemption, or deposits.
contract LocalPoints {
    address public immutable reviewer;
    uint256 public constant SIMULATION_CAP = 10000;
    uint256 public total;
    mapping(bytes32 => bool) public processed;
    mapping(address => uint256) public points;
    event Recognised(bytes32 indexed eventId, address indexed member, uint256 score);

    constructor() {
        require(block.chainid == 31337);
        reviewer = msg.sender;
    }

    function recognise(bytes32 eventId, address author, address member, uint256 score) external {
        require(msg.sender == reviewer && member != reviewer);
        require(author != address(0) && member != address(0) && author != member);
        require(eventId != bytes32(0) && !processed[eventId]);
        require(score > 0 && score <= 100 && total + score <= SIMULATION_CAP);
        processed[eventId] = true;
        points[member] += score;
        total += score;
        emit Recognised(eventId, member, score);
    }
}
